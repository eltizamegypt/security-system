export const metadata = { title: "التأسيس — Eltizam Security" };

export default function FoundationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div dir="rtl" className="px-4 pt-5 pb-24">
      {children}
    </div>
  );
}
