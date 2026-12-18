import Link from "next/link";

export default function NotFound() {
  return (
    <div dir="rtl" className="min-h-screen bg-[#13182B] flex items-center justify-center px-6">
      <div className="text-center">
        <div className="flex items-center justify-center gap-2 mb-6" aria-hidden="true">
          <span className="rotate-45 w-4 h-4 rounded-[3px] bg-[#7EC6EE]" />
          <span className="rotate-45 w-4 h-4 rounded-[3px] bg-[#CEDA51]" />
        </div>
        <p className="text-[#CEDA51] font-bold text-5xl mb-3" dir="ltr">404</p>
        <h1 className="text-white text-lg font-bold mb-2">الصفحة غير موجودة</h1>
        <p className="text-white/60 text-sm mb-8 max-w-xs mx-auto leading-relaxed">
          الشاشة اللي بتحاول توصلها مش متاحة — يا إما الرابط غلط، يا إما الموديول لسه تحت الإنشاء.
        </p>
        <Link
          href="/"
          className="inline-block bg-[#CEDA51] text-[#13182B] font-bold text-sm px-6 py-3 rounded-xl hover:opacity-90 transition-opacity"
        >
          الرجوع للوحة التحكم
        </Link>

        <p className="text-[11px] mt-10 text-white/60" dir="ltr">
          Developed &amp; Architect by <span className="font-bold text-[#CEDA51]">Major Ahmed Hadhoud</span>
        </p>
      </div>
    </div>
  );
}
