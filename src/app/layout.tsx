import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Receipt Manager | London Drinks', description: 'Emissão e gestão de recibos de prestação de serviços.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
