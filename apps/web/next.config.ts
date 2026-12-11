import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: [
    '@convosim/fsm',
    '@convosim/personas',
    '@convosim/runner',
    '@convosim/reporters',
  ],
};

export default nextConfig;
