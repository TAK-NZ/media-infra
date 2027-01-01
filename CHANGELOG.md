# CHANGELOG

## Emoji Cheatsheet
- :pencil2: doc updates
- :bug: when fixing a bug
- :rocket: when making general improvements
- :white_check_mark: when adding tests
- :arrow_up: when upgrading dependencies
- :tada: when adding new features

## Version History

### Pending Release

#### TLS 1.3

- :rocket: The playback (9996), API (9997) and WebRTC signalling (8889) listeners accept TLS 1.3 only, with the policy `ELBSecurityPolicy-TLS13-1-3-FIPS-PQ-2025-09`. A client without TLS 1.3 can no longer connect to them. RTMPS (1936) and RTSPS (8555) still accept TLS 1.2 and 1.3

#### Browser publishing
- :bug: A browser or other WebRTC publisher whose video starts late no longer loses it. MediaMTX dropped a track that arrived more than 2 seconds after the connection, for the whole session, so viewers saw a black picture. It now waits 10 seconds
#### Licence notice
- :pencil2: Update the licence notice in the README

### v9.24.0 - 2026-12-31

> [!NOTE]
> TAK-NZ versions follow [dfpc-coe/media-infra](https://github.com/dfpc-coe/media-infra). This release is level with
> upstream v9.24.0 and includes upstream v9.19.0 to v9.23.1.

- :rocket: A cached authorization of a CloudTAK video share link ends when the link expires
  - TAK-NZ: our CloudTAK does not create share links yet

#### Lambda runtime

- :arrow_up: The two Lambda functions that empty the media cluster on stack deletion now run on Node.js 26.x instead of 22.x
- :arrow_up: `aws-cdk-lib` 2.280.0, which moves the three provider framework functions CDK creates for them from Node.js 24.x to 26.x
- :arrow_up: The Lambda function that drains ECS tasks before an instance is terminated now runs on Python 3.15 instead of 3.13

#### Dependencies

- :arrow_up: `aws-cdk` CLI 2.1153.0
- :arrow_up: `minimatch` 11.0.31 in the development tools of both packages (GHSA-p9q2-3w37-w9wr)
- :arrow_up: `aws-cdk-lib` 2.280.1
- :arrow_up: `glob` 15.0.20 and `js-yaml` 4.3.3 in the development tools, through the overrides in `package.json` (GHSA-w4g8-mp59-hhc3, GHSA-2xrw-5p2q-h55j and three more `glob` advisories)
- :rocket: A root `.npmrc` sets `audit-level=critical`. `npm audit` still reports packages bundled inside `aws-cdk-lib` 2.280.1, which only a new CDK release can replace

#### Test streams keep KLV telemetry

- :bug: `test-streams/publish.sh` dropped the KLV telemetry of an MPEG-TS file when publishing over SRT, so the video played with no position data
- :pencil2: The test streams README explains how to publish a video with telemetry, and that SRT needs the passphrase of the path

#### External video sources
- :bug: Adding an outside RTSP, RTSPS, RTMP or SRT stream failed with `'srtPublishPassphrase' can only be used when source is 'publisher'`. A path that pulls from a source now has no SRT publish passphrase. SRT reads of it still need the read passphrase
- :bug: A path MediaMTX refused stopped the path sync at that point, so later Leases got no path and old paths were not removed. Each path is now synced on its own

#### Local build with fetched test video
- :bug: `npm run build` crashed with `Cannot create a string longer than 0x1fffffe8 characters` when `test-streams/media` held MPEG-TS video. The files end in `.ts`, so `tsc` compiled them as TypeScript. It now compiles only `bin`, `lib` and `test`

#### Container changes reach the deployment
- :bug: A change to the media container was not deployed unless `buildRevision` changed: the image tag stayed the same, so the build was skipped and the old image kept running behind a successful deployment. The image tag now includes a hash of `docker/`, `docker-container/` and `.dockerignore`
- :rocket: `buildRevision` is now 3. The first deployment with it rebuilds the image with all container changes since 2026-12-05, including SRT passphrases and the HLS proxy fixes of v9.18.0

> [!IMPORTANT]
> A publisher or reader that connects over SRT without the passphrase is rejected from that deployment on. Use the SRT URL of the Video Lease in CloudTAK.

### v9.23.1 - 2026-12-31

- :rocket: Open RTSPS (8322) and RTMPS (1936) in the security group and task port mappings
  - TAK-NZ: not taken. The Network Load Balancer already serves RTSPS (8555) and RTMPS (1936)

### v9.23.0 - 2026-12-31

- :tada: With `ACM_CERTIFICATE_ARN` set, MediaMTX also serves RTSPS (8322) and RTMPS (1936). Plain RTSP and RTMP stay available
  - TAK-NZ: not taken. TLS ends at the load balancer. Only the updated source guard patch of this release is used

### v9.22.0 - 2026-12-30

- :arrow_up: Update MediaMTX to 1.23.0
  - TAK-NZ: the version is set in `cdk.json`. The deprecated `authHTTPExclude` setting is removed from `mediamtx.yml`

### v9.21.0 - 2026-12-25

- :bug: A media segment of an outside HLS source was returned with every header the source sent, including its `Content-Type` - a user could point a Video Lease at a page of their own and have it served, as an active document, from the address of the Media Server. Only the headers a player needs are now passed on from an outside source, and every segment is sent with `X-Content-Type-Options: nosniff` and a sandboxing `Content-Security-Policy`
- :bug: A signed variant playlist URL was accepted on the segment route, which does not check the Lease - the playlist could still be read after the Lease expired, was deleted or had its read login changed. The segment route now makes the same Lease check for a playlist
- :bug: The management routes placed the path name in the address of the MediaMTX control API as written - a management token could reach other control API routes with an encoded `../`. A path name that is not a single path segment is now refused, in the management routes and in the path sync
- :bug: `POST /auth`, which MediaMTX calls on the loopback interface, was also answered on the public port. It is now only answered for a loopback caller
- :rocket: The internal Lease token sent to CloudTAK now expires after 2 minutes
- :rocket: `coturn::url` and `MTX_WEBRTCADDITIONALHOSTS` are only written to the MediaMTX config when they are hostnames or addresses
  - TAK-NZ: not taken. We have no `configure.ts` and no CoTURN
- :white_check_mark: Add tests for the path name check, the segment headers and the segment route Lease check

### v9.20.0 - 2026-12-25

- :bug: The HLS playlist route read a playlist from an outside source with no limit on its size or the time taken, and signed & cached every entry - a logged in user could point a Video Lease at a very large playlist of their own and exhaust the memory & CPU of the Media Server. A playlist is now limited to 1 MB, 5,000 entries and 10 seconds, and a single Lease to 20,000 cached entries - Credit @ferinode - BTY-2026-12-25-Media-Server-Oversized-Playlist
- :bug: A signed variant playlist URL of an outside HLS source was honoured for 12 hours without checking the Lease again - a viewer could keep watching after the Lease expired, was deleted or had its read login changed. The Lease is now checked each time a signed playlist URL is used, and the URL is bound to the read login the Lease had when it was issued - Credit @ferinode - BTY-2026-12-25-Variant-Playlist-Link-Outlives-Lease
- :bug: A Lease source with an uppercase scheme (`HTTP://`) was not recognised as an HLS source and was passed to MediaMTX, which refused it and stopped that round of the path sync. The scheme is now matched in either case, and a path that MediaMTX refuses no longer stops the remaining paths from being synced - BTY-2026-12-25-Uppercase-Source-Scheme-Skips-HLS-Guard
- :bug: The HLS playlist route placed the stream name in the address of its Lease lookup as written - an unauthenticated request with an encoded `../` in the stream name had the Media Server ask CloudTAK for a different route with its internal Lease token, and then fetch the `proxy` address named in the reply. A stream name that is not a single path segment is now refused before any request is made, and a reply that is not the Lease with that stream name is refused - Credit sarungt656@gmail.com - BTY-2026-12-25-Media-Server-Stream-Name-Path-Traversal
- :white_check_mark: Add tests for the playlist limits and the HLS playlist route

### v9.19.0 - 2026-12-25

- :bug: A Video Lease source (RTSP, RTMP or SRT) could answer with a redirect to an internal address, which MediaMTX followed without a check - a user could watch a stream on the internal network through a public address of their own. The MediaMTX build now refuses to connect a source to an internal address, at the moment of connecting and after a redirect - Credit @beartester34 - BTY-2026-12-23-Media-Server-Camera-Redirect-SSRF
- :rocket: Internal sources on the CloudTAK `media::proxy::allow` list are permitted for RTSP, RTMP, SRT and outside HLS sources. The list is read from `GET /api/video/proxy` on every sync - until CloudTAK has that route, every internal source is refused
  - TAK-NZ: TAK-NZ/CloudTAK has this route since it took upstream v14.21.13. The MediaMTX patch is in `docker-container/mediamtx/`
- :white_check_mark: Add tests for the source address check, run during the image build, and for the allow list sync
- :arrow_up: Update to TypeScript 7
- :rocket: Replace ESLint with type-aware `oxlint`, run before the tests, and fix the issues it reported
  - TAK-NZ: `npm run lint` failed before this, because the media container had no ESLint config

### v9.18.0 - 2026-12-24

> [!NOTE]
> TAK-NZ versions follow [dfpc-coe/media-infra](https://github.com/dfpc-coe/media-infra). This release is level with
> upstream v9.18.0 and includes upstream v9.17.0.

- :bug: A Video Lease with an outside HLS source was served without checking the read username & password of a secure Lease or its expiration - anyone knowing the path of the Lease could watch it without the password, and after it expired. The playlist route now refuses an expired Lease and requires the read login when the Lease has one - Credit @beartester34 - BTY-2026-12-23-Secure-Lease-Outside-Source-No-Password
- :bug: The `Authorization` header of a viewer is no longer forwarded to an outside HLS source
- :white_check_mark: Add tests for the Lease read checks

> [!NOTE]
> TAK-NZ: the v9.17.0 and v9.18.0 fixes are ported by hand into `docker-container/`, which differs from upstream's layout. A lease whose HLS source is on a private, loopback or link-local address is now refused with a 403, and a lease proxy that names the local MediaMTX output with a 400. Check for such leases before deploying.

- :rocket: `Test CDK code` also runs when a draft pull request is marked ready for review. It skips drafts, and `build-test` is a required check that a skipped job satisfies, so a pull request opened as a draft could be merged without the CDK tests having run unless a commit was pushed after it was marked ready. The `pull_request` trigger now lists `ready_for_review`.
- :pencil2: Remove `DEMO_TEST_DURATION`, which no longer exists, from `docs/AWS_GITHUB_SETUP.md`, and reword the notes on the change-set check, the override and the emergency path in section 5 and the changelog entries for the Demo Deployment change
- :rocket: Replace the Demo Testing Pipeline with a plain Demo Deployment. Demo stays on the `dev-test` profile and is no longer switched to the prod profile and back on every push to main. Removes the revert step, the instance type and task size overrides that the prod window needed, the `DEMO_TEST_DURATION` wait and the placeholder test
- :rocket: Rebuild the change-set validation. `validate-changeset.sh` now takes the template that `cdk synth` wrote, blocks any resource delete (change action `Remove`), and ignores removals of `AWS::Lambda::Version`
- :tada: Add `.github/accepted-deletes.txt`. A delete passes only when its logical ID is listed there, through a reviewed pull request
- :rocket: Remove the `[force-deploy]` commit message override and the `force_deploy` dispatch input. The deploy workflows no longer read the commit message
- :rocket: Remove `scripts/github/check-breaking-changes.sh` and its workflow step. The change-set check replaces it
- :rocket: Production Deployment synthesizes the prod template with the deploy flags before validating the change set
- :rocket: Stop running the CDK tests and the Demo and Production image builds on every push or tag as their own workflows. They still run on pull requests and inside the deployment workflows
- :pencil2: Update `docs/AWS_GITHUB_SETUP.md` sections 5, 6 and 9

#### Encrypt SRT with a passphrase per lease
- :rocket: SRT reads and publishes now need a passphrase. It is set in each path's MediaMTX configuration (`srtReadPassphrase` and `srtPublishPassphrase`), derived from the signing secret CloudTAK and this service already share (`docker-container/lib/srt-passphrase.ts`), so nothing is stored and CloudTAK computes the same value for the SRT URL it hands out. A client that sends none is rejected: SRT used to run unencrypted because no passphrase was ever set.
- :bug: The path sync no longer replaces every path every 10 seconds. It compared `runOnInit` as `""` against `undefined`, so it always saw a difference, and MediaMTX closes and recreates a path whenever its config is replaced. It now compares the settings the sync sets (`pathNeedsUpdate`), which also means a changed source of a proxied lease is picked up.
- The path `POST` and `PATCH` routes set the same passphrase.
> [!WARNING]
> Existing SRT URLs stop working, including feeds already pushed to TAK Server's Video Manager. Deploy this together with the CloudTAK release that adds `&passphrase=` to the SRT URL: each side rejects the other until both are deployed. Every path is replaced once when this is first deployed, which briefly disconnects its publisher.

#### Keep the WebRTC Elastic IP attached
- :bug: WebRTC ICE failed for every client (CloudTAK's Go Live stopped at `media connection timed out (ice checking)`) because the Elastic IP that MediaMTX advertises was not associated with the instance. The association was made once in user data, which runs only once per instance, and nothing re-attached the address after it was lost; a second instance claiming it with `--allow-reassociation` and then being removed is the likely cause. The user data now installs `media-eip.timer`, which every minute re-attaches the address when nothing holds it. It does not take the address from another instance, so a draining instance cannot take it back from its replacement; the boot-time association still takes it over.
> [!NOTE]
> The timer only exists on instances launched with this user data. After deploying, replace the media instance once (terminate it and the Auto Scaling group launches a new one; publishers reconnect), or associate the address by hand: `aws ec2 associate-address --instance-id <id> --allocation-id <eipalloc> --allow-reassociation`.

#### Upgrade the CDK
- :arrow_up: Upgrade `aws-cdk-lib` to 2.279.0 and `aws-cdk` to 2.1152.0. The new `aws-cdk-lib` bundles minimatch 11.0.12, which clears GHSA-3924-r96c-gp9w, so `npm audit` reports no findings in the root and `docker-container` packages
- :rocket: Remove `.npmrc`. It only lowered the audit level to `critical` while that finding was open
- :arrow_up: Require Node.js 26.15.1 or later. `engines` in both `package.json` files, the CI jobs (`setup-cdk` action and `cdk-test.yml`, which ran Node 22) and the `docker/media-infra` image (`node:26.15.1-alpine` instead of the floating `node:26-alpine`) now agree. MediaMTX stays at 1.22.1, which is the latest release

### v9.17.0 - 2026-12-24

- :bug: The HLS proxy refuses playlist, segment and redirect addresses on internal networks, and no longer lets a remote playlist name the local MediaMTX output (BTY-2026-06-06-Media-Server-HLS-Segment-SSRF)
- :white_check_mark: Add tests for the HLS proxy address checks
- :arrow_up: Add `@tak-ps/node-safeurl`

### v9.16.0 - 2026-12-05

> [!NOTE]
> TAK-NZ versions follow [dfpc-coe/media-infra](https://github.com/dfpc-coe/media-infra). This release is level with
> upstream v9.16.0 and carries the TAK-NZ specific changes under their own headings. The earlier TAK-NZ release
> `v10.0.0` (Fargate to EC2) is folded into this version, so no TAK-NZ release is numbered above upstream.

> [!WARNING]
> Upgrading from a release before the Fargate to EC2 move (previously numbered
> `v10.0.0`, now part of this version) is not backwards compatible. The media
> service moves from Fargate to EC2 with `host` network mode:
>
> - **A dedicated ECS cluster is created by this stack.** The shared BaseInfra
>   cluster is Fargate-only and cannot host EC2 capacity providers.
> - **MediaMTX's HLS listener (8888) is no longer publicly reachable.** It binds to
>   loopback and is served through the authenticated proxy on 9997. Clients using
>   `:8888` directly must move to `:9997`.
> - **Container instances run in public subnets** and require ARM64 (Graviton)
>   instance types to match the image architecture.
> - **A new `WebRtcIceIp` output exposes an Elastic IP** used solely as the WebRTC
>   ICE address. It is not published in DNS.

- :arrow_up: Update MediaMTX to 1.22.1
- :arrow_up: Update the builder Go image to `golang:1.27-alpine`; MediaMTX 1.21.2 and later require Go 1.27 (upstream v9.12.1)
- :arrow_up: Update builder and runtime Node images to `node:26-alpine` (Node 26.14) to pick up the Brotli decoder fix for CVE-2026-111497 (upstream v9.13.0)
- :bug: Fix HLS playback failing with `403 Invalid or expired signed URL` two minutes after it starts (upstream v9.9.0). A variant playlist URL is a long lived handle that a player reloads for the life of a live stream, but every signed URL carried the 120 s segment lifetime. Nested playlist URLs (`m3u8`, `m3u`) are now signed for 12 hours; media segments keep the 120 s lifetime, so the stale segment behaviour that the short lifetime was introduced for does not return. The resource cache entry behind each signed URL is written with the lifetime of its token plus 60 s, so an expiring mapping can no longer turn a valid token into a `404 Resource not found or expired`
- :bug: Include ephemeral leases when syncing paths from CloudTAK (upstream v9.11.0). The sync asked for `ephemeral=false`, so the lease created each time a user opens CoT-carried video looked unknown and its MediaMTX path was deleted on the next 10 s sync, before playback could start. It now asks for `ephemeral=all`, and ephemeral leases are retained or removed by their own expiry like any other lease
- :rocket: Pass the upstream MediaMTX error text through to HLS clients when a playlist fetch fails, instead of a generic `Failed to fetch playlist: 500: Internal Server Error` (upstream v9.10.0). A codec limit such as `the MPEG-TS variant of HLS supports H264 video only` is returned as `Stream cannot play: <reason>`
- :bug: Remove the deprecated `apiAllowOrigins` setting from `mediamtx.yml`. MediaMTX 1.22 logs a deprecation warning for it at every start. The control API listens on loopback only and only the Node app calls it, without `Origin` headers, so no CORS configuration is needed
- :pencil2: Document HLS codec support in the README
- :white_check_mark: Add container tests for the signed URL lifetimes and the matching cache lifetimes, the upstream error text extraction, and the `ephemeral=all` lease query
- :arrow_up: Update the npm dependencies of both packages within their ranges. This clears the `cross-spawn` (critical) and `minimatch` (low) findings in `docker-container`, so `npm audit` reports no vulnerabilities there. `aws-cdk-lib` 2.278.0 and `aws-cdk` 2.1149.0 are already the latest releases
- :rocket: Restore `.npmrc` (`audit-level=critical`) in the root package. `aws-cdk-lib` 2.278.0 bundles minimatch 11.0.9, which is affected by GHSA-3924-r96c-gp9w (low, fixed in 11.0.10). npm overrides do not apply to bundled dependencies and no CDK release bundles 11.0.10 yet. The file documents the cause and when to remove it
- :rocket: Align the `package.json` versions (root and `docker-container`) with upstream at `9.16.0`

The sections below are TAK-NZ specific changes that are not part of upstream.

#### Move from Fargate to EC2 with host networking

WebRTC ICE needs direct UDP connectivity between client and server. Fargate's
`awsvpc` networking cannot provide that path, which is why the previous release
had to ship with WebRTC disabled. `host` network mode on EC2 removes that
constraint.

- :tada: Enable WebRTC end to end — signalling on 8889 plus ICE on 8189 over UDP with TCP fallback
- :rocket: Replace `FargateTaskDefinition`/`FargateService` with `Ec2TaskDefinition`/`Ec2Service` using `NetworkMode.HOST`
- :rocket: Add EC2 capacity: dedicated ECS cluster, explicit `AWS::EC2::LaunchTemplate`, Auto Scaling Group and ECS capacity provider with managed scaling
- :rocket: Build the container image for ARM64 (Graviton) and validate that the configured instance type is a Graviton family

#### Split the client path in two

Everything except ICE stays behind the load balancer. ICE alone needs a direct
route, so it gets a static Elastic IP on the instance.

- :rocket: The load balancer terminates TLS for RTMPS (1936), RTSPS (8555), playback (9996), WebRTC signalling (8889) and the API/HLS proxy (9997), and passes SRT (8890) through unmodified since SRT encrypts itself
- :rocket: Add an Elastic IP used solely as the WebRTC ICE address. The instance associates it at boot and MediaMTX advertises it as an ICE candidate, so it never appears in DNS — clients receive it inside the WebRTC negotiation
- :rocket: Pass the ICE address in from CDK rather than reading instance metadata, which would otherwise race the boot-time association and could advertise the instance's ephemeral public address
- :rocket: Attach target groups to the Auto Scaling Group rather than the ECS service, which sidesteps the ECS limit of five target groups per service. Health checks probe the API port, so a target whose task is not running is still marked unhealthy

#### Keep TLS out of the container

The load balancer integrates with ACM natively, so the shared BaseInfra
certificate is used as-is and the container holds no certificate material.

- :rocket: Every MediaMTX listener and the Node API server are plaintext; TLS terminates at the load balancer and forwards decrypted traffic inside the VPC
- :rocket: The container carries no certificate handling code, no ACM permissions on the task role, and no certificate tooling in the image

#### Reduce network exposure

- :rocket: Bind MediaMTX's HLS listener and control API to loopback; the only path to HLS is the proxy on 9997, which enforces lease authorisation and rewrites manifests to signed URLs
- :rocket: The instance accepts non-ICE ports only from the load balancer's security group. ICE is the single port open to the internet on the instance itself
- :rocket: `enableInsecurePorts` now governs whether the plaintext RTMP/RTSP ingest listeners exist at all

#### Reliability and correctness

- :bug: Enable `ECS_ENABLE_TASK_IAM_ROLE_NETWORK_HOST` on the container instance. Task IAM roles are off by default under `host` network mode, so without this the container receives no task credentials and EFS IAM authorisation fails
- :bug: Fix the MediaMTX build's architecture smoke test, which read `go env GOARCH` after that variable had been overridden for cross-compilation. The check always believed the binary was natively runnable and tried to execute an ARM64 binary on the build host
- :bug: Fix EFS being destroyed on stack deletion in production — the removal policy was hardcoded and now follows `general.removalPolicy`
- :bug: Fix `npx cdk` resolving to the CDK app instead of the CDK CLI; `package.json` declared a `bin` entry named `cdk` that shadowed the real CLI once `bin/cdk.js` had been compiled
- :bug: Fix npm deploy/synth/diff scripts passing `--context environment=` when the app reads `envType=`
- :rocket: Hold full capacity through deployments (`MinimumHealthyPercent: 100`) and enable the deployment circuit breaker with rollback; a restarting media server drops every in-flight stream
- :rocket: Tune UDP socket buffers on the host so MediaMTX gets large buffers from the OS default, avoiding the `setsockopt` failure that previously killed the container
- :rocket: Move the EFS mount to `/opt/mediamtx`. Mount targets stay in the private subnets — they are per Availability Zone rather than per subnet, so one serves every instance in that AZ regardless of which subnet the instance sits in
- :rocket: Build the final image stage with no `RUN` steps at all. Commands there execute as the target architecture, which cannot run when cross-building for ARM64 from an x86-64 host without QEMU binfmt handlers
- :rocket: Propagate service tags to tasks and enable enhanced Container Insights in both environments
- :rocket: Make MediaMTX log level configurable per environment and overridable from the CLI

#### Tests

- :white_check_mark: Add `media-infra-synth.test.ts` — 36 assertions against the synthesised template covering host networking, TLS termination per port, target group wiring, the ICE path bypassing the load balancer, network exposure, deployment configuration and EFS retention
- :white_check_mark: Remove tests that asserted on local literals rather than real behaviour

#### Dependencies

- :arrow_up: `aws-cdk-lib` 2.266.0, `aws-cdk` 2.1138.0, `constructs` 10.8.1, `jest` 30.4.2, `ts-jest` 29.4.12, `@types/node` 26.2.0
- :arrow_up: Container: `typescript` 7.0.2, `undici` 8.10.0, `uuid` 14.0.2, `eslint` 10.9.0, `@openaddresses/batch-schema` 10.27.0, `@sinclair/typebox` 0.34.52, `node-cron` 4.6.0, `tsx` 4.23.12
- :arrow_up: Root TypeScript held at 6.0.3; `ts-jest` requires `typescript <7`
- :arrow_up: `npm audit` reports no vulnerabilities in either package

#### Offer hybrid post-quantum key exchange on the TLS listeners
- :rocket: Change `sslPolicy` of the five TLS listeners (RTMPS, RTSPS, playback, API and WebRTC signalling) from `ELBSecurityPolicy-TLS13-1-2-Res-2021-06` to `ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09` (`SslPolicy.TLS13_12_RES_PQ`). The protocols and cipher suites are the same (TLS 1.2 with restricted suites, and TLS 1.3); the policy adds hybrid post-quantum key exchange (ML-KEM) for TLS 1.3 clients that offer it, and other clients negotiate a classical key exchange as before. The SRT listener (UDP) and the opt-in plaintext listeners have no TLS policy. The change updates the listeners in place with no replacement.
- :white_check_mark: Update test/unit/tls-policy.test.ts to expect the new policy
#### Fix the cross-spawn npm audit finding
`npm audit` reported a critical finding, GHSA-ghv9-86vm-4v8m (command injection on Windows), in cross-spawn 7.0.x. It is a
transitive dependency of Jest (through `execa`), so it affects the test tooling only. `aws-cdk-lib` 2.278.0 and
`aws-cdk` 2.1149.0 are already the latest releases.
- :arrow_up: Update cross-spawn to 7.1.2 in `package-lock.json` with `npm audit fix`, so `npm audit` reports no findings
- :arrow_up: Update `@types/node` to 26.6.11
#### Fix deleting the stack

- :bug: Deleting the MediaInfra stack failed with `The specified capacity provider is in use and cannot be removed` on `MediaComputeMediaCluster…` (`AWS::ECS::ClusterCapacityProviderAssociations`) and needed a manual scale-down of the Auto Scaling group. CloudFormation removes the capacity provider from the cluster before it deletes the group, and ECS refuses while the one container instance is still registered. The group has a minimum of one instance and managed scaling never removes the last one, so this happened on every delete (seen on `TAK-Akl-MediaInfra` in ap-southeast-6).
- :tada: New `MediaClusterDrain` construct, a custom resource that does nothing on create and update and, on delete, sets the Auto Scaling group to zero instances and waits (up to 15 minutes, checking every 15 seconds) until no container instance is registered in the cluster. The ECS service depends on it, so on delete the service goes first, then the cluster is emptied, then the capacity provider is removed. It also depends on the Auto Scaling group with its ECS drain hook, so the hook still works and drains the instance cleanly. Without that dependency the instance sat in `Terminating:Wait` for about four minutes after the hook Lambda had been deleted. Deploying adds two small Lambda functions, the custom resource provider and its state machine. Nothing changes for the running instance.
- :white_check_mark: Tests for the handlers (create and update do nothing, delete scales to zero, a missing group or cluster is fine, other errors fail) and for the delete ordering in the template. Not yet tested by deleting a real stack.

#### Upgrade CDK and clear the npm audit findings
aws-cdk-lib 2.278.0 bundles minimatch 11.x, which fixes GHSA-g3hv-75wg-m249, so `npm audit` reports no findings and the
critical-only audit policy is no longer needed.
- :arrow_up: Upgrade `aws-cdk-lib` to 2.278.0, `aws-cdk` to 2.1149.0 and `@types/node` to 26.6.6
- :rocket: Remove `.npmrc` (`audit-level=critical`), as its own comment instructs once the finding clears
> [!NOTE]
> TypeScript stays on 6.0.3. TypeScript 7 removes the JavaScript compiler API that `ts-jest` and `ts-node` need, and
> `ts-jest` 29.4.15 only supports TypeScript below 7.
#### Keep the dev-test task size during the Demo prod window
Run 44428468381 of the Demo pipeline hung for an hour in the prod-window deploy until the AWS session token expired
(`ExpiredToken`), which also blocked the revert job because the stack was still `UPDATE_IN_PROGRESS`. The cause was the
previous change: the prod profile's task (2 vCPU, 8 GiB) no longer fits on the `t4g.large` instance (8 GiB in total), so
ECS could never place the new task and the service deployment never stabilised.
- :bug: The prod-window deploy in `demo-deploy.yml` also passes `--context taskCpu` and `--context taskMemory` from the dev-test profile in `cdk.json`
- :bug: The `deploy-and-test` job has `timeout-minutes: 30`, so a stuck deployment fails early
#### Keep the instance type during the Demo prod window
The Demo pipeline deploys the `prod` profile and then reverts to `dev-test`. The prod profile's `t4g.xlarge` was
written to the launch template for the length of the window, flipping it between `t4g.xlarge` and `t4g.large` on every
run. A running instance is never replaced when the template changes, so the oversized Demo instance launched during an
earlier prod window stayed a `t4g.xlarge` from August to November 2026 (it was replaced by hand with an instance refresh,
and Test was already a `t4g.large`).
- :bug: The prod-window deploy in `demo-deploy.yml` passes `--context instanceType=<dev-test instance type>`, read from `cdk.json`, so the launch template no longer changes during the window
#### Set the npm audit policy for the bundled minimatch finding
`npm audit` reports two moderate findings on aws-cdk-lib 2.277.0 (the latest release)
and aws-cdk 2.1148.1. They share one root cause: GHSA-g3hv-75wg-m249 in the copy of
minimatch 10.2.6 that is bundled inside aws-cdk-lib. npm overrides do not apply to
bundled dependencies, and the fix (aws/aws-cdk PR #39595) is not in a release yet.
- :rocket: Add `.npmrc` with `audit-level=critical` so `npm audit` fails only on critical findings, with a comment recording the cause and when to remove it

#### Pin the container instance count to one

The Auto Scaling Group allowed two instances while only one MediaMTX task ever
runs. Because the NLB target groups are attached to the ASG rather than to task
placement, the second instance was registered as a target for all six listeners
without running the task, and the load balancer balanced onto it. Roughly half of
all client connections failed — observed in practice during a deployment as
connection refused on RTMP, I/O errors on SRT and empty replies on HLS and WebRTC,
while RTSP happened to hit the good target.

- :bug: Set `maxCapacity` to 1 for both environments; a stream exists only on the MediaMTX process it was published to, so a second instance cannot serve it
- :bug: Reject `maxCapacity > 1` in `validateEnvConfig` so the constraint cannot regress through a context override
- :white_check_mark: Add validation coverage for the capacity rule

> [!NOTE]
> This makes deployments a hard cutover rather than a rolling replacement, so a
> publisher must reconnect afterwards. That is a deliberate tradeoff: the
> alternative silently black-holes about half of all client connections for the
> length of a health-check window.

#### Let the ECS service replace its task

The service asked for `minHealthyPercent: 100` / `maxHealthyPercent: 200`, which
requires two tasks to run concurrently during a deployment. That is impossible
here and deadlocks the update:

- The task uses `host` network mode, so it exclusively owns host ports 1935, 8554,
  8889, 8890, 9996, 9997 and 8189. A second task cannot be placed beside it.
- With the instance count pinned to one there is nowhere else to place it. A
  `t4g.large` registers 7813 MiB and the running task holds 4096 MiB, leaving
  3717 MiB, so ECS fails placement with `TaskFailedToStart: RESOURCE:MEMORY`
  before it even reaches the port conflict.

ECS therefore retried placement indefinitely while refusing to stop the task
holding the resources, leaving CloudFormation in `UPDATE_IN_PROGRESS`.

Holding the old task open never protected streams in any case: a stream lives
inside the single MediaMTX process it was published to and there is no session
migration, so publishers are dropped by the cutover regardless.

- :bug: Set `minHealthyPercent: 0` and `maxHealthyPercent: 100` so the old task is stopped before the replacement starts
- :bug: Disable Availability Zone Rebalancing. ECS rejects `maximumPercent <= 100` while it is on, and it defaults to on for new services. There is nothing for it to do here: a single task on a single instance has no uneven AZ distribution to correct, and letting ECS move the task between AZs is the instance churn this stack is trying to avoid
- :white_check_mark: Update the deployment-safety test to assert stop-then-start

#### Move GitHub Actions off the deprecated Node 20 runtime

Workflow runs were warning that `actions/checkout@v4`, `actions/setup-node@v4` and
`aws-actions/configure-aws-credentials@v4` target Node 20 and were being forced
onto Node 24.

Versions match `auth-infra`, `tak-infra` and `base-infra` rather than being chosen
independently, so the four repositories stay in step. After the bump the
`setup-cdk` composite action is byte-identical to `auth-infra`'s, which is also
the evidence that these majors work with these inputs unchanged.

- :arrow_up: `actions/checkout` v4 to v7
- :arrow_up: `actions/setup-node` v4 to v7
- :arrow_up: `aws-actions/configure-aws-credentials` v4 to v6
- :arrow_up: `softprops/action-gh-release` v2 to v3
- :arrow_up: `docker/setup-qemu-action` and `docker/setup-buildx-action` v3 to v4

> [!NOTE]
> `configure-aws-credentials@v5` is still Node 20; v6 is the first major on Node
> 24, so a single-major bump would not have cleared the warning.

#### Build pre-built images for ARM64

The CI image build was still targeting `linux/amd64` while the EC2 migration moved
the service onto Graviton (`t4g`) instances. A deploy with
`usePreBuiltImages=true` therefore pulled an amd64 image onto an ARM64 host and
every task died immediately:

```
exec /start: exec format error
Container "MediaMtxContainer" exited with code 255
```

Three tasks failed in a row, the deployment circuit breaker tripped, and the
stack rolled back. The CDK-built path was never affected because it already sets
`platform: ecrAssets.Platform.LINUX_ARM64`; only the workflow was left behind.

- :bug: Build with `--platform linux/arm64` in both the demo and production image workflows
- :bug: Switch from `docker build` to `docker buildx build`. This is required rather than cosmetic: the Dockerfile pins its builder stages with `--platform=$BUILDPLATFORM`, which only BuildKit populates — under the classic builder it expands to nothing
- :bug: Add `docker/setup-qemu-action`, needed for the stages that must execute target-architecture binaries. The Go and npm builds run natively on the amd64 runner and cross-compile, so emulation is limited to the final stage
- :bug: Pass `MEDIAMTX_BASE_IMAGE` and `MEDIAMTX_BRANCH` build args, which the workflow omitted, so a pre-built image and a CDK-built image are now the same artefact rather than silently diverging from the configured version
- :bug: Bump `mediamtx.buildRevision` to 2 in both environments. The workflow skips the build when the tag already exists, so the existing amd64 `mediamtx-1.19.0-r1` images would otherwise be reused and the failure would repeat
- :rocket: Push via `buildx --push` instead of a separate `docker push`, which writes the manifest correctly for a single-platform build

#### Scope the Docker build context

The container asset is defined with `directory: '.'` and there was no
`.dockerignore`, so the entire repository was both shipped to the Docker daemon
and folded into the asset fingerprint. Two consequences: builds transferred
hundreds of megabytes they never read, and any unrelated edit changed the image
hash, producing a new task definition and an unnecessary container restart on the
next deploy. Running `test-streams/fetch.sh` was enough to do it, because the
fetched video lands inside the build context.

- :rocket: Add `.dockerignore`, reducing the staged build context from 458 MiB to 244 KiB. Only `docker/media-infra/Dockerfile` and `docker-container/` are sent, which is all the Dockerfile reads
- :rocket: Editing `test-streams/` or fetching test media no longer changes the container image hash, while changes under `docker-container/` still do

> [!NOTE]
> This changes the image hash once, so the next deploy rebuilds and replaces the
> task. Verified by building the staged context for `linux/arm64`: every layer
> cached against the previous full-context build, confirming the copied content is
> byte-identical.

#### Tighten health check timings

The AWS defaults (30s interval, threshold 3) give 90 seconds in each direction.
That matters whenever more than one instance is registered: a replacement is not
servable for 90s after its task is ready, and an instance that has lost its task
keeps receiving traffic for 90s. The second case was observed black-holing
roughly half of all client connections during a deployment.

- :rocket: Target group health checks move to a 10s interval, 5s timeout and both thresholds at 2, shrinking each window to about 20s. Thresholds are kept equal, which NLB has historically required
- :rocket: Container health check interval drops from 30s to 10s. The container serves about a second after start, but a 30s interval delayed the first probe to t+30 and left ECS over a minute from steady state. This does not change client-visible downtime, since the target groups attach to the ASG rather than the service, but it decides how quickly the deployment circuit breaker reacts to a broken image
- :pencil2: `startPeriod` stays at 60s deliberately: a success inside the start period marks the container healthy immediately, so a generous value costs nothing when startup is fast while still covering a cold image pull

#### Fix HLS playlist caching

Live HLS playlists were served with no `Cache-Control` while Express stamped a
weak `ETag` onto every body. Nothing told the client the playlist was volatile,
and the validator actively invited revalidation. Tolerant players (hls.js, and so
CloudTAK's own player) ride through this by polling again when the media sequence
has not advanced, but native players stall at the live edge after 10-15 seconds
and then need several reloads to recover.

- :bug: Send `Cache-Control: no-store, no-cache, must-revalidate` on HLS manifests, and suppress the `ETag` by using `res.end` rather than `res.send`
- :bug: Stop forwarding `if-none-match` / `if-modified-since` / `if-range` upstream when fetching a playlist we rewrite — upstream's validators do not describe our rewritten body, and a 304 from upstream surfaced to the client as a 500
- :bug: Reduce the signed segment URL TTL from 10 minutes to 120 seconds. A typical live window retains only ~90s of segments, so a paused client resumed with a still-valid token pointing at segments the origin had already deleted, and got an opaque upstream 404 instead of a clean expiry
- :bug: Tie the resource cache TTL to the signed URL TTL (plus a 60s margin) so the token is always what expires first, producing a 403 rather than a misleading 404

#### Add stream test harness

- :tada: Add `test-streams/` — generates a DJI-like drone feed, publishes it on a loop, and verifies that all five protocols actually deliver media
- :white_check_mark: `verify.sh` decodes frames on RTSP, RTMP, SRT and HLS, walks the full HLS master → media → segment chain, asserts playlists are uncacheable, and checks WebRTC ICE advertises the Elastic IP. Exits non-zero on failure
- :rocket: `fetch.sh` normalises sources to a shared profile (H.264 Main, fixed 2s GOP, no B-frames, `-nal-hrd cbr`, AAC-LC 48 kHz) approximating DJI's HD / SD / Smooth uplink tiers
- :rocket: `publish.sh` chains several clips through the concat demuxer with `-c copy` for a continuous looping feed
- :rocket: Assets are video-only by default. ATAK plays any audio track it receives, so an embedded reference tone is audible to the operator; `TS_AUDIO=tone` opts back in when the audio path is what is being tested
- :rocket: Drop the Big Buck Bunny source now that real aerial footage is catalogued; as synthetic animation its motion said little about how the pipeline handles a drone feed. Note that no remaining source is redistributable, so none should be pulled from CI
- :rocket: `publish.sh` and `verify.sh` accept a full feed URL in place of a bare UUID, so another environment needs no extra flags
- :pencil2: Document why an `.m3u8` source cannot exercise RTSP/RTMP/SRT/WebRTC: `syncPaths()` skips MediaMTX path creation for HTTP sources, so those streams are served by the Node proxy and no MediaMTX path exists

> [!NOTE]
> No test media is committed. The drone clips are royalty-free stock from
> dronestock.com and are fetched on demand into the gitignored
> `test-streams/media/`.

#### Set the TLS policy on the load balancer listeners
- :tada: Set `sslPolicy` to `ELBSecurityPolicy-TLS13-1-2-Res-2021-06` (`SslPolicy.TLS13_RES`) on the five TLS listeners of the media network load balancer: RTMPS, RTSPS, playback, API and WebRTC signalling. Without it AWS applies `ELBSecurityPolicy-2016-08`, which still allows TLS 1.0 and 1.1 and CBC cipher suites. TLS 1.2 (restricted suites) and TLS 1.3 remain; every client of the encrypted media endpoints is expected to support them. The SRT listener (UDP, encrypted by SRT itself) and the opt-in plaintext RTMP and RTSP listeners have no TLS policy. The change updates the listeners in place with no replacement.
- :white_check_mark: Add test/unit/tls-policy.test.ts: every TLS listener, in both profiles, names that policy, so a new TLS listener without one fails the test.

### v9.15.1 - 2026-11-17

> [!NOTE]
> TAK-NZ: not applicable. The `libatomic` fix is for the amd64 Node 26 runtime. TAK-NZ builds the image for ARM64 only, and the final image stage has no `RUN` steps. The ARM64 image was built and started with Node 26.14 to confirm.

- :bug: Install `libatomic` in the final image so the amd64 Node 26 runtime can start
- :white_check_mark: Build the amd64 and arm64 images in CI and confirm `node` starts

### v9.15.0 - 2026-11-16

- :arrow_up: Update MediaMTX to 1.21.4

### v9.14.0 - 2026-11-06

> [!NOTE]
> TAK-NZ: not adopted. The single instance is pinned by the Auto Scaling Group (`maxCapacity` of 1, so there is no scale-in to protect against) and the Elastic IP is associated at boot from user data. The service already had a container health check, a 300 s health check grace period and a deployment circuit breaker.

- :bug: Associate the media EIP from inside the service task (`lib/eip.ts`) and reconcile it every minute so the address follows the task wherever ECS places it; the one-shot host UserData association is removed
- :bug: Enable capacity provider managed termination protection and draining, protect ASG instances from scale-in, and terminate `OldestInstance` so a post-deploy scale-in can no longer remove the host running the new task
- :rocket: Add a container health check on `:9997` and a 300s service health check grace period so deployments wait for the new task to serve before stopping the old one

### v9.13.0 - 2026-11-06

- :arrow_up: Update builder and runtime Node images to `node:26-alpine` (Node 26.13+) to pick up the Brotli decoder fix for CVE-2026-111497 - Closes: https://github.com/dfpc-coe/media-infra/issues/61
- :arrow_up: Update GitHub Actions to `actions/checkout@v7`, `actions/setup-node@v7`, `docker/setup-buildx-action@v4`, `docker/setup-qemu-action@v4`, and `softprops/action-gh-release@v3`
- :rocket: Remove the `wftak-staging` image build from the ECR workflow

### v9.12.1 - 2026-10-15

- :bug: Bump MediaMTX builder image to `golang:1.27-alpine`; MediaMTX v1.21.2 requires Go 1.27

### v9.12.0 - 2026-10-15

> [!NOTE]
> TAK-NZ: the secret handling was already in place. The MediaMTX version is now 1.22.1 (see v9.16.0).

- :arrow_up: Update to MediaMTX@1.21.2
- :rocket: Move AWS Secrets from Task Definition's `Environment` to `Secrets` to avoid logging sensitive data in ECS Task logs

### v9.11.0 - 2026-08-11

- :bug: Sync all leases regardless of if they are ephemeral to ensure source based leases are retained

### v9.10.0 - 2026-08-09

> [!NOTE]
> TAK-NZ: the error pass-through is adopted. `hlsVariant` is left at the MediaMTX default `lowLatency` rather than pinned to `fmp4`. It is also fragmented MP4 based and keeps Low-Latency HLS, which the proxy supports.

- :bug: Pass the upstream MediaMTX error text through to HLS clients when a playlist fetch fails, instead of a generic `Failed to fetch playlist: 500: Internal Server Error`. A codec limit such as `the MPEG-TS variant of HLS supports H264 video only` is now returned as `Stream cannot play: <reason>` - Closes: https://github.com/dfpc-coe/CloudTAK/issues/1641
- :tada: Pin the HLS variant explicitly to `fmp4` in `mediamtx.yml` - unlike `mpegts` (H264 video and MPEG-4 Audio only), fMP4 segments support H265, Opus & more
- :pencil2: Document HLS codec support and the reason `mpegts` is not used in the README

### v9.9.0 - 2026-07-29

- :bug: Fix HLS proxy streams failing with `403 Invalid or expired signed URL` after 10 minutes of playback. A variant playlist URL is a long
lived handle that a player reloads for the life of a live stream, so it is now signed with a session length token rather than a segment length one

### v9.8.1 - 2026-07-29

> [!NOTE]
> TAK-NZ: not applicable. The log level is already configurable per environment as `LOG_LEVEL`.

- :tada: Expose a `MEDIAMTX_LOGLEVEL` environment variable for setting the MediaMTX log level, wired to a new `MediaMTXLogLevel` CloudFormation parameter (replaces `LOG_LEVEL`/`LogLevel`)

### v9.8.0 - 2026-07-25

> [!NOTE]
> TAK-NZ: not applicable. The CDK stack builds the image for ARM64 only.

- :rocket: Add support for multiarch builds and test to ensure no regressions - Closes: https://github.com/dfpc-coe/media-infra/issues/53

### v9.7.0 - 2026-07-23

- :arrow_up: Update to MediaMTX@1.19.2

### v9.6.0 - 2026-07-19

> [!NOTE]
> TAK-NZ: CoTURN configuration is not adopted. WebRTC ICE is served directly from the Elastic IP, so no TURN relay is needed.

- :rocket: Rewrite build script as typescript
- :tada: Add support for CoTURN configuration

### v9.5.0 - 2026-07-02

- :arrow_up: Update MediaMTX to v1.19.0 (multi-stage Docker build from source)
- :tada: Add internal MediaMTX auth endpoint (`127.0.0.1:9995`) with 5-minute in-memory cache to reduce CloudTAK API load
- :tada: Enable WebRTC support — NLB listeners, security group rules, and ECS port mappings for ports 8889 (TCP) and 8189 (UDP/TCP)
- :tada: Add ACM certificate export support — container fetches TLS cert at startup via `ACM_CERTIFICATE_ARN` and enables WebRTC encryption
- :rocket: Add `ACM_CERTIFICATE_ARN` environment variable to ECS task definition; grant task role ACM export permissions
- :rocket: Rewrite `start` script from bash to POSIX sh; replace `yq` dependency with `sed`; use `exec /mediamtx` for proper PID 1
- :rocket: Switch to multi-stage Dockerfile — TypeScript compiled at build time, no `tsx` runtime needed, Node 24
- :rocket: HLS proxy now supports HEAD requests, `Range`/conditional request headers, streaming pipeline (no full-segment buffering), and abort-on-disconnect
- :rocket: Manifest rewriting uses SHA-256 hashes instead of random UUIDs for deterministic signed URLs; adds LL-HLS tag support (`#EXT-X-PART`, `#EXT-X-PRELOAD-HINT`)
- :bug: Fix do-while pagination off-by-one in `listMediaMTXPathsMap` and `listCloudTAKPaths`
- :bug: Remove `any` casts in proxy and response streaming; narrow `verifySignedUrl` return type
- :arrow_up: Update `undici` to v8, `uuid` to v14, `eslint` to v10, `typescript` to v6
- :arrow_up: Remove unused `axios` dependency from docker-container
- :white_check_mark: Update ECS mocked test to include WebRTC target groups

### v8.4.0 - 2025-12-29

- :arrow_up: Update MediaMTX to v1.15.6

### v8.3.1 - 2025-12-16

- :arrow_up: Update MediaMTX to v1.15.5
- :tada: Add complete Node.js API server with Express
- :tada: Add HLS manifest proxying and rewriting
- :tada: Add JWT-based signed URL generation
- :rocket: Migrate from CLOUDTAK_URL to API_URL environment variable
- :rocket: Enhanced persistence logic with better error handling
- :rocket: Add MediaMTX API proxying routes
- :rocket: Add authentication middleware
- :rocket: Improved sync frequency (every 10 seconds)

### v8.3.0 - 2025-12-15

- :rocket: Migrate Signing to use JsonWebTokens
- :white_check_mark: Add automated CI tests for manifest generation

### v8.2.0 - 2025-12-12

- :bug: Proxy all HLS requests to ensure Authentication data isn't lost on redirects

### v8.1.0 - 2025-12-10

- :bug: Resilient Startup
- :arrow_up: MediaMTX@1.15.5

### v8.0.1 - 2025-11-25

- :rocket: Add additional logging on API Failures

### v8.0.0 - 2025-11-25

> ![!WARNING]
> This version introduces breaking changes to the API_URL environment variable.
> Previously the Media Server expected the full URL including the `/api` prefix.
> From this version onwards, only the base URL should be provided.

- :rocket: Don't expect `/api` prefix in the API_URL

### v7.2.0 - 2025-11-20

- :arrow_up: Update to MediaMTX@1.15.4

### v7.1.0 - 2025-11-18

- :tada: Support additional HLS Streams in proxy

### v7.0.2 - 2025-11-13

- :bug: Fix circular API dependency

### v7.0.0 - 2025-11-13

> [!WARNING]
> This version introduces breaking changes to the Proxy API and HLS Proxying support.
> CloudTAK@12 and above is required to use this version.

- :rocket: Complete NodeJS Proxy API as well as HLS Proxying support

### v6.1.0 - 2025-11-06

- :rocket: Introduce NodeJS Proxy API to intercept and trigage config updates in a future version

### v6.0.0 - 2025-09-22

> [!WARNING]
> The `CLOUDTAK_URL` Env Var is now called `API_URL` for consistency across all CloudTAK services.

### v5.2.0 - 2025-09-22

- :arrow_up: Update MediaMTX@1.15.0

### v5.1.0 - 2025-08-10

- :rocket: Support removing expired leases from the config

### v5.0.0 - 2025-08-10

- :tada: Remove all on disk config in favour of API based sync with the upstream CloudTAK service

### v4.5.0 - 2025-08-09

- :rocket: Change to RunOnInit

### v4.4.0 - 2025-08-09

- :rocket: Allow overriding Health Check Ports/Protocols

### v4.3.0 - 2025-08-08

- :rocket: Use `runOnDemand` with `ffmpeg` for more reliable external stream ingestion

### v4.2.0 - 2025-08-04

- :arrow_up: Update `mediamtx@1.13.1`
  
### v4.1.0 - 2025-07-07

- :arrow_up: Update `mediamtx@1.13.0`

### v4.0.3 - 2025-06-24

- :rocket: Fix diff generation for config

### v4.0.2 - 2025-06-24

- :rocket: Use unified limit value

### v4.0.1 - 2025-06-24

- :rocket: Fix paging bug in config

### v4.0.0 - 2025-06-12

- :rocket: Migrate to VPC-2.0

### v3.4.0 - 2025-06-09

- :arrow_up: Update to MediaMTX@1.12.3

### v3.3.4 - 2025-04-29

- :bug: Remove process.env.Environment requirement from persist

### v3.3.3 - 2025-04-17

- :tada: Second GHR test

### v3.3.2 - 2025-04-17

- :tada: Second GHR test

### v3.3.1 - 2025-04-17

- :tada: Initial GHR test

### v3.3.0 - 2025-04-14

- :tada: Update MediaMTX@1.12

### v3.2.0

- :tada: Enable Playback API by default

### v3.1.0

- :bug: Small bugs in path generation & diff comparison

### v3.0.0

- :tada: Reverse the management of state, instead checking CloudTAK for a list of Video Leases

### v2.21.0

- :rocket: Add Playback List

### v2.20.1

- :arrow_up: Update Core Deps

### v2.20.0

- :rocket: Ensure `management` User is retained

### v2.19.0

- :arrow_up: Update `mediamtx@1.11.2`

### v2.18.0

- :white_check_mark: Add basic tests of persist script
- :tada: Explicitly add path names to `any` user if there is not another user controlling their access

### v2.17.0

- :arrow_up: Update MediaMTX to `v1.11.1`
- :bug: Fix Lints

### v2.16.0

- :bug: Change DependsOn Strategy

### v2.15.0

- :rocket: Lock to SubnetA for time being to ensure a single EIP can be used for access

### v2.14.0

- :arrow_up: Update `MediaMTX@1.10.0`

### v2.13.1

- :bug: UDP Ports health check on alternate service

### v2.13.0

- :tada: Perform JSON Diff before writing config file if a diff has been detected.
- :rocket: Setup TS Build step and enable in GH Actions
- :rocket: Health Check each individual port/protocol
- :tada: Enable SRT by default

### v2.12.0

- :rocket: Finish persistance script

### v2.11.0

- :rocket: Add persistance script

### v2.10.0

- :rocket: Add KMS Key Alias

### v2.9.1

- :bug: Flip Resource name

### v2.9.0

- :rocket: Remove unused AWS Secret

### v2.8.0

- :rocket: Add RTMP

### v2.7.1

- :bug: Fix bug in password setting

### v2.7.0

- :rocket: Use password from Secret Store

### v2.6.0

- :rocket: Support for proxying HLS Streams

### v2.5.0

- :rocket: Consistent API responses

### v2.4.0

- :rocket: Expose all ports dynamically via PORTS array

### v2.3.0

- :tada: Load Initial Config if one doesn't exist otherwise load from volume

### v2.2.0

- :tada: Add Secret for future API Access

### v2.1.0

- :tada: Add TLS Certificate for API

### v2.0.0

- :rocket: Build out ECS Service
- :tada: **Breaking** Seperate TaskDefinition between `-task` & `-service`

### v1.4.0

- :rocket: Expose API Port
- :tada: Setup EFS for persisant config

### v1.3.0

- :rocket: Deploy behind ELB as ECS Service

### v1.2.0

- :rocket: Cut down config table

### v1.1.0

- :rocket: Add Custom Config File

### v1.0.1

- :rocket: Add releaser

### v1.0.0

- :rocket: Initial Release

