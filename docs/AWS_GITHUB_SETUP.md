# AWS GitHub Actions Setup for MediaInfra

This guide covers setting up GitHub Actions for the MediaInfra repository, building on the base infrastructure already configured in BaseInfra.

## Prerequisites

**⚠️ Important:** Steps 1-2 from the [BaseInfra AWS GitHub Setup](https://github.com/TAK-NZ/base-infra/blob/main/docs/AWS_GITHUB_SETUP.md) must be completed first:
- Route 53 DNS setup
- GitHub OIDC Identity Provider and IAM roles

> **Note:** The organization variables and secrets configured in BaseInfra will be used for both environments.

**Required Infrastructure:** Ensure these stacks are deployed before MediaInfra:
- BaseInfra (VPC, ECS, KMS, ACM)
- AuthInfra (Authentication services)
- TakInfra (TAK Server)
- CloudTAK (API and media services)

## 3. GitHub Environment Setup for MediaInfra

### 3.1 Create Environments

In your MediaInfra GitHub repository, go to **Settings → Environments** and create:

1. **`production`** environment
   - **Protection rules:**
     - Required reviewers: Add team leads
     - Wait timer: 5 minutes
     - Deployment branches and tags: Select "Selected branches and tags"
       - Add rule: "v*" (for version tags like v1.0.0)

2. **`demo`** environment
   - **Protection rules:**
     - Deployment branches and tags: Select "Selected branches and tags"
       - Add rule: "main"

## 4. Branch Protection Setup

**Configure branch protection for `main`** to ensure only tested code is deployed:

1. Go to **Settings → Branches → Add rule**
2. **Branch name pattern**: `main`
3. **Enable these protections:**
   - ☑️ Require a pull request before merging
   - ☑️ Require status checks to pass before merging
     - ☑️ Require branches to be up to date before merging
     - ☑️ Status checks: Select "Test CDK code" after first workflow run

## 5. Breaking Change Detection for MediaInfra

### 5.1 What is blocked

`scripts/github/validate-changeset.sh` creates a CloudFormation change set for the stack and stops the deploy if
the change set **deletes any resource** (change action `Remove`). It runs in Demo Deployment and in Production
Deployment, before `cdk deploy`. Resource replacements are not checked.

The change set is made from the template that the deploy step uses, with the same profile, stack name, context and
image tag. Removals of `AWS::Lambda::Version` are ignored: CDK names that resource after the function's properties,
so a new function image or code removes one Version and adds another. A Version is an immutable snapshot and
holds no data.

If CloudFormation cannot create the change set at all (for example an early validation error), the script
prints a warning and skips the check. CloudFormation then enforces its own constraints during the deploy.

### 5.2 Accepting a deliberate delete

A delete passes only when its CloudFormation logical ID is listed in `.github/accepted-deletes.txt`. The
failing step prints the logical IDs it blocked. Add them, with a comment, in the same pull request that
removes the resource, so a reviewer sees both. Keep the entry until the change has reached Production (the
next `v*` tag), because Demo and Production can see different deletes, then remove it in a later PR.

There is no override in the commit message or in a workflow input. For an emergency, deploy by hand with the
break-glass procedure instead of the pipeline.

## 6. GitHub Actions Workflows

### 6.1 Workflow Architecture

```mermaid
graph TD
    A[Push to main] --> B[CDK Tests]
    A --> C[Build Images]
    B --> D[Validate Change Set]
    C --> D
    D --> E[Deploy Demo]
    H[Create v* tag] --> I[CDK Tests]
    H --> J[Build Prod Images]
    I --> K[Manual Approval]
    J --> K
    K --> L[Deploy Production]
```

### 6.2 Demo Deployment Workflow (`demo-deploy.yml`)

**Triggers:**
- Push to `main` branch
- Manual dispatch

**Jobs:**
1. **test**: Run CDK unit tests and linting
2. **build-images**: Build MediaMTX Docker images
3. **deploy-demo**: Synthesize with the built image tag, validate the change set against the live Demo stack, deploy

Demo stays on the `dev-test` profile for the whole run. It is not switched to the prod profile and back, so the
media server restarts once per deploy and not twice. The prod profile is covered by the CDK unit tests, and by
Production Deployment on a version tag. To try the prod profile on a live stack, deploy it by hand to Test.

Every CDK command in this workflow uses the same flags, defined once as `CDK_CONTEXT` at the top of the file
(`envType=dev-test`, `stackName`), plus `usePreBuiltImages` and the built image tag.

### 6.3 Production Deployment Workflow (`production-deploy.yml`)

**Triggers:**
- Version tags (`v*`)
- Manual dispatch

**Jobs:**
1. **test**: Run CDK unit tests
2. **build-images**: Build production MediaMTX images
3. **deploy-production**: Deploy to production with built images (requires approval)

### 6.4 Image Building Process

**Build Process:**
1. Checkout repository code
2. Build MediaMTX Docker image with CloudTAK integration
3. Tag images with commit SHA and environment tags
4. Push images to ECR
5. Deploy using pre-built images for faster deployment

**Image Tags:**
- `{commit-sha}` - Specific commit build
- `dev-latest` - Latest development build
- `prod-latest` - Latest production build
- `v{version}` - Release version tags

## 7. Required Secrets and Variables

### 7.1 Organization Secrets and Variables

The core organization secrets (`DEMO_AWS_ACCOUNT_ID`, `DEMO_AWS_ROLE_ARN`, `DEMO_AWS_REGION`,
`PROD_AWS_ACCOUNT_ID`, `PROD_AWS_ROLE_ARN`, `PROD_AWS_REGION`) and variables (`DEMO_STACK_NAME`,
`DEMO_TEST_DURATION`, `DEMO_R53_ZONE_NAME`) are configured once at the organization level in
[BaseInfra's setup guide](https://github.com/TAK-NZ/base-infra/blob/main/docs/AWS_GITHUB_SETUP.md#3-github-organization-setup-one-time-configuration)
and used by every layer, including this one.

### 7.2 Repository Variables

| Variable | Description | Values | Usage |
|----------|-------------|--------|-------|
| `ECR_REPOSITORY` | ECR repository name for MediaMTX images | `tak-media-infra` | Image storage and deployment |
| `ENABLE_INSECURE_PORTS` | Enable RTMP/RTSP insecure ports for testing | `true`, `false` | Demo environment testing only |

## 8. Composite Actions

Location: `.github/actions/setup-cdk/action.yml`. Same purpose and benefits as
[BaseInfra's composite action](https://github.com/TAK-NZ/base-infra/blob/main/docs/AWS_GITHUB_SETUP.md#8-composite-actions) -
consolidates checkout, Node.js setup, AWS credentials, and dependency installation into one step.

## 9. Verification

Test the MediaInfra setup:

1. **Demo Deployment:** Push to `main` branch → Should run the tests, build the image, validate the change set and deploy demo with the dev-test profile
2. **Production:** Create and push version tag:
   ```
   git tag v1.0.0
   git push origin v1.0.0
   ```
   → Should require approval → Deploy after approval

### 9.1 Deployment Flow

**Main Branch Push:**
```
Push to main → Tests + Build Images → Change set validation → Demo (dev-test profile)
```

**Version Tag Push:**
```
Tag v* → Tests + Build Images → Change set validation → Production (prod profile) [requires approval]
```

**Benefits:**
- Demo is stable: it is not switched between profiles, so the media server restarts once per deploy
- Deletes are blocked in both environments unless a reviewed pull request accepts them
- Separation: Independent workflows for demo and production deployment

## 10. Troubleshooting

### 10.1 Common Workflow Issues

Generic workflow issues (missing secrets/variables, breaking-change validation, image build
failures, CDK synthesis errors, deployment timeouts) and their solutions are covered in
[BaseInfra's troubleshooting table](https://github.com/TAK-NZ/base-infra/blob/main/docs/AWS_GITHUB_SETUP.md#10-troubleshooting) -
identical here. MediaInfra adds one more:

| Issue | Symptoms | Solution |
|-------|----------|----------|
| **Streaming Tests Fail** | Cannot connect to MediaMTX | Verify security groups and NLB configuration |

### 10.2 MediaInfra Specific Issues

**Common MediaInfra Problems:**

- **MediaMTX Container Issues:** Check container logs for MediaMTX startup errors
- **CloudTAK Integration:** Verify CloudTAK API secrets are accessible
- **Streaming Protocol Issues:** Check security group rules for streaming ports
- **Load Balancer Health:** Verify NLB target group health checks
- **ECR Image Issues:** Confirm images are built and tagged correctly
- **Authentication Failures:** Check CloudTAK API connectivity and secrets

**Troubleshooting Steps:**

1. Check MediaMTX version in Docker image
2. Verify stack status in CloudFormation console
3. Review ECS service logs for container issues
4. Test streaming endpoints manually
5. Confirm CloudTAK API integration
6. Check NLB target group health
7. Verify security group rules for streaming ports

### 10.3 Dependencies on Other TAK Layers

**Required BaseInfra Resources:**
- VPC and networking (subnets, security groups)
- ECS cluster for container deployment
- KMS keys for encryption
- Route 53 hosted zones for DNS
- ECR repositories for Docker images

**Required AuthInfra Resources:**
- Authentication services (not directly used but part of stack dependencies)

**Required TakInfra Resources:**
- TAK server (not directly used but part of stack dependencies)

**Required CloudTAK Resources:**
- CloudTAK API endpoints for authentication
- Signing secrets for stream authentication
- Media secrets for additional security

Ensure BaseInfra, AuthInfra, TakInfra, and CloudTAK are deployed and stable before deploying MediaInfra changes.