import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Web 3D Metaverse Exhibition',
  description: 'Auto-Expand Modular 3D Virtual Gallery with Non-VR & Google Cardboard VR support',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased">{children}</body>
    </html>
  );
}
