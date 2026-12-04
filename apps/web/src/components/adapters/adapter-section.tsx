// One section of an adapter's page: a heading with its icon, then its body.
// The page keeps to four sizes of text (page, section, item, field) and two
// colours, black and grey, so the eye has somewhere to land.

import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export function SectionIcon({ icon: Glyph }: { icon: LucideIcon }) {
  return (
    <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
      <Glyph className="h-[17px] w-[17px]" aria-hidden />
    </span>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-[16px] font-semibold text-gray-900 @[460px]:text-[18px]">{children}</h2>;
}

export function Section({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <SectionIcon icon={icon} />
        <SectionTitle>{title}</SectionTitle>
      </div>
      {children}
    </section>
  );
}

/** The one grey line a section shows while its content is read, or when it couldn't be. */
export function QuietLine({ children }: { children: ReactNode }) {
  return <p className="m-0 text-[14px] text-gray-500">{children}</p>;
}
