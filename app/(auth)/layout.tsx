import { LanguageSwitcher } from '@/components/layout/language-switcher';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-porcelain px-4">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[20px] bg-rose text-[28px] font-bold text-white">
            M
          </span>
          <h1 className="mt-4 text-[30px] font-bold tracking-tight text-ink">merko</h1>
          <p className="mt-1 text-sm text-warm-gray">Casme & Avelis</p>
        </div>
        {children}
      </div>
    </div>
  );
}
