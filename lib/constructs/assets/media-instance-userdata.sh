#!/bin/bash
#
# User data for the MediaMTX ECS container instance.
#
# Tokens of the form __NAME__ are substituted by media-ec2-compute.ts before
# upload: the ECS cluster name, the region and the Elastic IP allocation ID. That
# form is used rather than ${NAME} so the tokens cannot collide with the shell's
# own parameter expansion below.
#
set -euxo pipefail

#
# Join the ECS cluster
#
cat <<EOF > /etc/ecs/ecs.config
ECS_CLUSTER=__CLUSTER_NAME__
ECS_ENABLE_CONTAINER_METADATA=true
ECS_ENABLE_SPOT_INSTANCE_DRAINING=true
# Task IAM roles are off by default for host network mode and must be opted
# into. Without this the container gets no task credentials, so EFS IAM
# authorisation fails.
# See https://repost.aws/knowledge-center/ecs-iam-task-roles-config-errors
ECS_ENABLE_TASK_IAM_ROLE=true
ECS_ENABLE_TASK_IAM_ROLE_NETWORK_HOST=true
EOF

systemctl enable --now docker
systemctl enable ecs
systemctl start --no-block ecs
echo "ECS agent start queued; ecs.service runs after cloud-final.service completes."

#
# Raise UDP socket buffer limits.
#
# MediaMTX benefits from a large UDP read buffer for WebRTC ICE and SRT. Raising
# the OS default here means it gets one without calling setsockopt(SO_RCVBUF),
# which fails hard when the kernel limit is lower than the requested size.
#
cat <<'EOF' > /etc/sysctl.d/99-media-webrtc.conf
net.core.rmem_max = 8388608
net.core.rmem_default = 4194304
net.core.wmem_max = 8388608
net.core.wmem_default = 4194304
EOF

sysctl --system || true

#
# Attach the Elastic IP, and keep it attached.
#
# This address is only used as the WebRTC ICE candidate - client-facing DNS points
# at the load balancer, which gates traffic on its own health checks. So there is
# no need to defer association until the media API is up; attaching it eagerly
# means the address is ready before the task starts advertising it.
#
# User data runs once per instance, so a one-shot association is not enough:
# MediaMTX advertises the Elastic IP whether or not anything owns it, and once the
# address is released from the instance (a second instance claiming it with
# --allow-reassociation and then going away did this on the first deployment)
# every ICE check times out with nothing in the stack to notice. The script below
# therefore also runs from a timer and re-attaches the address whenever it is
# unassociated.
#
if ! command -v aws >/dev/null 2>&1; then
    if command -v dnf >/dev/null 2>&1; then
        dnf install -y awscli || true
    elif command -v yum >/dev/null 2>&1; then
        yum install -y awscli || true
    fi
fi
cat <<'EOF' > /usr/local/sbin/media-eip-attach
#!/bin/bash
#
# Attach the WebRTC ICE Elastic IP to this instance.
#
#   media-eip-attach --takeover   attach it even if another instance holds it
#                                 (boot: a replacement instance takes over)
#   media-eip-attach              attach it only when nothing holds it (timer)
#
# The timer never takes the address from another instance, so an old instance that
# is still draining during a replacement cannot pull it back from the new one.
set -euo pipefail
region=__AWS_REGION__
allocation_id=__EIP_ALLOCATION_ID__
token=$(curl --fail --silent --show-error --request PUT \
    "http://169.254.169.254/latest/api/token" \
    --header "X-aws-ec2-metadata-token-ttl-seconds: 60")
instance_id=$(curl --fail --silent --show-error \
    --header "X-aws-ec2-metadata-token: $token" \
    "http://169.254.169.254/latest/meta-data/instance-id")
holder=$(aws ec2 describe-addresses \
    --region "$region" \
    --allocation-ids "$allocation_id" \
    --query 'Addresses[0].InstanceId' \
    --output text)
if [ "$holder" = "$instance_id" ]; then
    exit 0
fi
if [ "${1:-}" != "--takeover" ] && [ "$holder" != "None" ]; then
    echo "EIP $allocation_id is held by $holder, leaving it"
    exit 0
fi
aws ec2 associate-address \
    --region "$region" \
    --instance-id "$instance_id" \
    --allocation-id "$allocation_id" \
    --allow-reassociation
echo "Associated EIP $allocation_id with $instance_id (was held by $holder)"
EOF
chmod 0755 /usr/local/sbin/media-eip-attach
cat <<'EOF' > /etc/systemd/system/media-eip.service
[Unit]
Description=Keep the WebRTC ICE Elastic IP attached to this instance
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/media-eip-attach
EOF
cat <<'EOF' > /etc/systemd/system/media-eip.timer
[Unit]
Description=Check that the WebRTC ICE Elastic IP is attached

[Timer]
OnBootSec=2min
OnUnitActiveSec=1min
AccuracySec=10s

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now media-eip.timer
if ! command -v aws >/dev/null 2>&1; then
    echo "warning: awscli unavailable, cannot associate EIP; WebRTC ICE will not work"
    exit 0
fi
for attempt in $(seq 1 10); do
    if /usr/local/sbin/media-eip-attach --takeover; then
        exit 0
    fi
    echo "Attempt $attempt: EIP association failed, retrying"
    sleep 10
done
# Not fatal: the timer keeps trying
echo "warning: failed to associate EIP after retries"
