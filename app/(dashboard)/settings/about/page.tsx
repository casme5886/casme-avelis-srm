import pkg from '../../../../package.json';
import { AboutView } from '@/components/settings/about-view';

export default function AboutPage() {
  return <AboutView version={pkg.version} commit={(process.env.SOURCE_COMMIT || '').slice(0, 7)} />;
}
