import type { Metadata } from 'next';
import {
  Anton,
  Barlow_Condensed,
  Plus_Jakarta_Sans,
  Space_Mono,
} from 'next/font/google';
import 'animate.css/animate.min.css';
import './globals.css';
import { ToastHost } from '@/components/ui/ToastHost';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-barlow-condensed',
  display: 'swap',
});

const anton = Anton({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-anton',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const spaceMono = Space_Mono({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-space-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Museum Animasi Pra-Sinema — Web 3D Exhibition',
  description:
    'Pameran virtual 3D interaktif alat optik animasi pra-sinema dengan Mode Non-VR dan Google Cardboard VR.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${barlowCondensed.variable} ${anton.variable} ${plusJakartaSans.variable} ${spaceMono.variable}`}
    >
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
