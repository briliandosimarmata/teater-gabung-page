import type {NextConfig} from 'next';
const nextConfig:NextConfig={
 output:'standalone',
 outputFileTracingRoot:process.cwd(),
 serverExternalPackages:['better-sqlite3'],
 poweredByHeader:false,
 images:{localPatterns:[{pathname:'/images/**',search:''},{pathname:'/media/**',search:''}]},
 async headers(){return [
  {source:'/:path*',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow, noarchive'},{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'X-Frame-Options',value:'DENY'}]},
  {source:'/admin/:path*',headers:[{key:'Cache-Control',value:'private, no-store'}]},
  {source:'/api/:path*',headers:[{key:'Cache-Control',value:'no-store'}]},
 ];},
};
export default nextConfig;
