import NamasteWorld from "@/components/home/NamasteWorld";

export default function HeroSection() {
  return (
    <div className="flex flex-col items-center px-1 pt-2 text-center sm:pt-4">
      <NamasteWorld />
      <h1 className="mt-1 flex max-w-[min(100%,22rem)] flex-col gap-1.5 font-heading text-xl font-medium leading-[1.08] tracking-tight text-zinc-900 sm:max-w-none sm:text-2xl md:text-3xl lg:text-4xl">
        <span className="block">
          <span className="text-violet-600">Create</span>, Edit & Manage
        </span>
        <span className="block">
          your <span className="text-violet-600">documents</span> for FREE.
        </span>
      </h1>
    </div>
  );
}
