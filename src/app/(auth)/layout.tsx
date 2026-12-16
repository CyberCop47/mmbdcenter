export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh w-full flex-1 items-center justify-center bg-background px-4 py-8">
      {children}
    </main>
  );
}
