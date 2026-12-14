import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: "İş Güvenliği ve Yangın Raporlama Sistemi",
  description: "Fotoğraflı iş güvenliği denetim raporları oluşturma platformu",
};

export default function RootLayout({ children }) {
  return (
    <html lang="tr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-white text-slate-900">
        <nav className="border-b border-slate-200 bg-white py-4 px-6 sticky top-0 z-50">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            {/* Left: Logo + Title */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-orange-600/10 flex items-center justify-center text-orange-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V5a2 2 0 002-2h2a2 2 0 002 2v14a2 2 0 002-2h-2m0 0l3-3m3 3l-3-3" />
                </svg>
              </div>
              <h1 className="font-semibold text-lg tracking-tight">İş Güvenliği Sistemi</h1>
            </div>

            <div className="flex items-center">
              <a
                href="/"
                className="bg-orange-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-orange-700 transition-all shadow-sm shadow-orange-500/20 whitespace-nowrap"
              >
                Yeni Rapor Oluştur
              </a>
            </div>
          </div>
        </nav>
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
