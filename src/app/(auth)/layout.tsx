export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-[100vw] min-h-[100vh] items-center justify-center bg-zinc-950">
      <div className="min-h-[90vh] w-full max-w-md rounded-2xl border p-8 shadow-sm border-zinc-800 bg-zinc-900 flex flex-col justify-center items-center">
        {children}
      </div>
    </div>
  );
}
