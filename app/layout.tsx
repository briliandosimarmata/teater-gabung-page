import type {Metadata} from 'next';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/source-serif-4/400.css';
import '@fontsource/source-serif-4/400-italic.css';
import './globals.css';
export const metadata:Metadata={title:{default:'Teater Gabung — Ruang Karya Mahasiswa UNSIKA',template:'%s | Teater Gabung'},description:'Kenali Teater Gabung, UKM kesenian Universitas Singaperbangsa Karawang. Jelajahi pementasan, sastra, lukisan, musik, dan prestasi kami.',icons:{icon:'/images/logo.png'},robots:{index:false,follow:false}};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="id"><body><a className="skip-link" href="#main-content">Lewati ke konten</a>{children}</body></html>;
}
