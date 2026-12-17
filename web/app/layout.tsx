import '@fontsource-variable/dm-sans';
import './style.css';
import './guide.css';
import './maps.css';
import './tour.css';

export const metadata = {
  title: 'Milepost • Fleet mileage integration',
  description: 'Independent fleet integration demo with synthetic trip data.',
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
