import Image from "next/image";

const ESIGN_ILLUSTRATION_SRC = "/illustrations/esign-workflow.webp";

export default function EsignOnlineIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-3xl overflow-hidden rounded-[2rem] border border-[#F1EAEA] bg-[#F1EAEA] shadow-sm">
      <div className="relative aspect-[16/9] w-full bg-[#F1EAEA]">
        <Image
          src={ESIGN_ILLUSTRATION_SRC}
          alt="E-sign document workflow illustration"
          fill
          className="object-contain p-6 sm:p-8"
          sizes="(max-width: 768px) 92vw, 720px"
        />
      </div>
    </div>
  );
}
