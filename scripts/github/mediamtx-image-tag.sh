#!/usr/bin/env bash
# Prints the ECR tag of the MediaMTX image: mediamtx-<version>-r<buildRevision>-<hash>
#
# The build workflows skip a tag that already exists, so the tag has to change whenever the image
# would. The hash covers the committed files in docker/, docker-container/ and .dockerignore. The
# build and the deploy workflows both take the tag from here, so they cannot disagree.
#
# Usage: mediamtx-image-tag.sh <dev-test|prod>
set -euo pipefail

ENV_TYPE=${1:?usage: mediamtx-image-tag.sh <dev-test|prod>}
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

VERSION=$(jq -er --arg env "$ENV_TYPE" '.context[$env].mediamtx.version' cdk.json)
REVISION=$(jq -er --arg env "$ENV_TYPE" '.context[$env].mediamtx.buildRevision' cdk.json)
HASH=$(git ls-tree -r HEAD -- .dockerignore docker docker-container | git hash-object --stdin | cut -c1-12)

echo "mediamtx-${VERSION}-r${REVISION}-${HASH}"
