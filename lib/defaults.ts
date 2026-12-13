import type {Settings, Work, Achievement} from './types';
export const defaultSettings: Settings = {
 name:'Teater Gabung', tagline:'Salam kalbu, selalu di hati', university:'Universitas Singaperbangsa Karawang',
 heroLabel:'UKM Kesenian · UNSIKA', heroTitle:'Tempat cerita menemukan panggungnya.',
 heroDescription:'Bertemu, berproses, dan berkarya. Teater Gabung menjadi ruang tumbuh bagi ekspresi dan kreativitas mahasiswa.',
 heroImage:'/images/theatre-reference.jpg',heroImageAlt:'Foto ilustrasi latihan teater; bukan dokumentasi Teater Gabung.',
 heroImageCredit:'Foto ilustrasi · York College of Pennsylvania',heroImageCreditUrl:'https://www.ycp.edu/academics/programs/theatre',
 aboutTitle:'Mengenal Teater Gabung',
 aboutText:'Teater Gabung adalah Unit Kegiatan Mahasiswa Universitas Singaperbangsa Karawang yang bergerak di bidang seni teater. Di sini, proses berkesenian berjalan bersama semangat kebersamaan, tanggung jawab, dan kerja kolektif.\n\nBerawal dari kegiatan pementasan mahasiswa pada 1998, ruang berkarya ini kemudian berkembang menjadi UKM Teater Gabung yang resmi berdiri pada Februari 2000. Perjalanannya terus hidup melalui pementasan dan beragam ekspresi seni.',
 contactTitle:'Mari terhubung.',contactIntro:'Untuk kolaborasi, informasi kegiatan, atau mengenal Teater Gabung lebih dekat.',
 contactName:'Kominfo Teater Gabung',whatsapp:'',email:'',address:'Universitas Singaperbangsa Karawang\nKarawang, Jawa Barat',mapUrl:'',instagram:'',youtube:'',spotify:'',tiktok:''
};
const base={excerpt:'',body:'',author:'',date:'',location:'',medium:'',cover:'',images:[] as string[],attachment:'',streamUrl:'',status:'published' as const,featured:true,isExample:true,version:1,updatedAt:'2026-10-18T00:00:00.000Z'};
export const defaultWorks: Work[] = [
 {...base,id:'sample-stage',slug:'di-balik-cahaya-panggung',kind:'stage',title:'Di Balik Cahaya Panggung',excerpt:'Contoh album pementasan',body:'Contoh halaman dokumentasi. Ganti foto dan informasi ini dengan arsip pementasan Teater Gabung melalui CMS.',cover:'/images/theatre-reference.jpg',images:['/images/theatre-reference.jpg'],sortOrder:0},
 {...base,id:'sample-poem',slug:'yang-tinggal-setelah-riuh',kind:'poem',title:'Yang Tinggal Setelah Riuh',excerpt:'Contoh karya puisi',body:'Di kursi yang mulai lengang,\nkita menyimpan tepuk tangan.\nBukan untuk mengulang malam,\ntetapi untuk mengingat:\nkita pernah berani bersuara.\n\n— Teks contoh untuk tampilan karya.',sortOrder:1},
 {...base,id:'sample-art',slug:'pertemuan-dalam-rupa',kind:'art',title:'Pertemuan dalam Rupa',excerpt:'Contoh tata letak lukisan',body:'Ruang untuk menjelaskan gagasan, medium, dan proses penciptaan lukisan. Sampul ini merupakan ilustrasi tata letak.',sortOrder:2},
 {...base,id:'sample-story',slug:'kursi-terakhir',kind:'story',title:'Kursi Terakhir',excerpt:'Contoh karya cerpen',body:'Lampu panggung mulai padam ketika ia menemukan selembar kertas di kursi terakhir. Ada cerita yang belum selesai dibacakan malam itu.\n\n— Cuplikan contoh, bukan karya resmi UKM.',sortOrder:3},
 {...base,id:'sample-script',slug:'sebelum-tirai-turun',kind:'script',title:'Sebelum Tirai Turun',excerpt:'Contoh naskah lakon',body:'BABAK I\n\nSebuah ruang latihan. Dua kursi saling berhadapan. Seseorang masuk membawa naskah yang belum diberi judul.\n\n— Potongan lakon contoh untuk tampilan website.',sortOrder:4},
 {...base,id:'sample-music',slug:'suara-dari-ruang-kita',kind:'music',title:'Suara dari Ruang Kita',excerpt:'Ruang karya musik',body:'Tambahkan tautan karya YouTube atau Spotify melalui CMS untuk menampilkan pemutar di halaman ini.',sortOrder:5}
];
export const defaultAchievements: Achievement[] = [
 {id:'sample-award-stage',title:'Nama penghargaan pementasan',organizer:'Nama festival atau penyelenggara',year:'',level:'',description:'Contoh susunan prestasi. Ganti dengan data penghargaan resmi UKM melalui CMS.',image:'',status:'published',isExample:true,sortOrder:0,version:1,updatedAt:base.updatedAt},
 {id:'sample-award-writing',title:'Nama pencapaian karya sastra',organizer:'Kategori lomba dan tingkat kegiatan',year:'',level:'',description:'Contoh susunan prestasi. Ganti dengan data penghargaan resmi UKM melalui CMS.',image:'',status:'published',isExample:true,sortOrder:1,version:1,updatedAt:base.updatedAt}
];
