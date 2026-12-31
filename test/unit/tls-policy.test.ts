/**
 * TLS policy of the load balancer listeners.
 *
 * A listener created without `sslPolicy` gets `ELBSecurityPolicy-2016-08`, which still allows TLS 1.0 and 1.1 and CBC
 * suites. RTMPS and RTSPS, which take video from senders we do not control, must allow TLS 1.2 (restricted suites) and
 * 1.3 only. Playback, the API and WebRTC signalling must allow TLS 1.3 only.
 */
import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { MediaInfraStack } from '../../lib/media-infra-stack';
import { mockDevConfig, mockProdConfig } from '../__fixtures__/mock-configs';
import { MEDIAMTX_PORTS } from '../../lib/utils/constants';
const INGEST_TLS_POLICY = 'ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09';
const HTTP_TLS_POLICY = 'ELBSecurityPolicy-TLS13-1-3-FIPS-PQ-2025-09';
function synth(environment: 'prod' | 'dev-test', config: typeof mockDevConfig | typeof mockProdConfig, overrides: Record<string, unknown> = {}) {
  const app = new App();
  const stack = new MediaInfraStack(app, `TAK-Tls-${environment}-MediaInfra`, {
    environment,
    // usePreBuiltImages resolves the container image to an ECR URI, so no Docker daemon is needed
    envConfig: { ...config, usePreBuiltImages: true, ...overrides } as any,
    env: { account: '123456789012', region: 'us-west-2' },
  });
  return Template.fromStack(stack);
}
type ListenerResource = { Properties: { Protocol: string; Port: number; SslPolicy?: string } };
describe.each([
  ['dev-test', mockDevConfig, {}],
  ['dev-test with the plaintext ports', mockDevConfig, { enableInsecurePorts: true }],
  ['prod', mockProdConfig, {}],
] as const)('listener TLS policy (%s)', (name, config, overrides) => {
  const template = synth(name === 'prod' ? 'prod' : 'dev-test', config, overrides);
  const listeners = Object.values(template.findResources('AWS::ElasticLoadBalancingV2::Listener')) as ListenerResource[];
  const tls = listeners.filter((listener) => listener.Properties.Protocol === 'TLS');
  test('the load balancer has its five TLS listeners', () => {
    expect(tls.map((listener) => listener.Properties.Port).sort()).toEqual(
      [MEDIAMTX_PORTS.RTMPS, MEDIAMTX_PORTS.RTSPS, MEDIAMTX_PORTS.PLAYBACK, MEDIAMTX_PORTS.API, MEDIAMTX_PORTS.WEBRTC].sort()
    );
  });
  const policyOfPort = (port: number) => tls.find((listener) => listener.Properties.Port === port)?.Properties.SslPolicy;

  test.each([MEDIAMTX_PORTS.RTMPS, MEDIAMTX_PORTS.RTSPS])('ingest port %i allows TLS 1.2 and 1.3', (port) => {
    expect(policyOfPort(port)).toBe(INGEST_TLS_POLICY);
  });

  test.each([MEDIAMTX_PORTS.PLAYBACK, MEDIAMTX_PORTS.API, MEDIAMTX_PORTS.WEBRTC])('port %i allows TLS 1.3 only', (port) => {
    expect(policyOfPort(port)).toBe(HTTP_TLS_POLICY);
  });
  test('the UDP and plaintext TCP listeners carry no TLS policy', () => {
    for (const listener of listeners.filter((l) => l.Properties.Protocol !== 'TLS')) {
      expect(listener.Properties.SslPolicy).toBeUndefined();
    }
  });
});
