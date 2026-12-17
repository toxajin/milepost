export default {
  devIndicators: false,
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }];
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: 'http://127.0.0.1:3311/api/:path*' }];
  },
};
