import Image from "next/image";
import { HomeCtaLink } from "@/components/analytics/HomeCtaLink";

const APPS = [
  {
    href: "/resume/start",
    surface: "home_app_resume",
    title: "Resume",
    description: "80+ ATS-conscious layouts templates. Select > Edit > Download.",
    icon: "/dock/resume.svg",
    tint: "border-black/5 bg-violet-50",
  },
  {
    href: "/tools",
    surface: "home_app_esign",
    title: "E-sign",
    description: "Sign a PDF, then share it to countersign.",
    icon: "/dock/esign.svg",
    tint: "border-black/5 bg-sky-50",
  },
  {
    href: "/dashboard/login",
    surface: "home_app_publisher",
    title: "Publisher",
    description: "Invite-only ad-tech partners.",
    icon: "/dock/docs.svg",
    tint: "border-black/5 bg-amber-50",
  },
  {
    href: "/games",
    surface: "home_app_games",
    title: "Games",
    description: "Four browser games, so you never get bored.",
    icon: "/dock/games.svg",
    tint: "border-black/5 bg-emerald-50",
  },
  {
    href: "/tools/invoice",
    surface: "home_app_invoice",
    title: "Invoice",
    description: "Create & Manage, customised Invoice for your enterprise.",
    icon: "/dock/invoice.svg",
    tint: "border-black/5 bg-rose-50",
  },
  {
    href: "/prompts",
    surface: "home_app_prompts",
    title: "AI Prompt Library",
    description: "Ready AI prompts for all your needs.",
    icon: "/dock/prompts.svg",
    tint: "border-black/5 bg-indigo-50",
  },
  {
    href: "/projects",
    surface: "home_app_projects",
    title: "Institution Projects",
    description: "Create and share academic project reports.",
    icon: "/dock/projects.webp",
    tint: "border-[#F6B26B] bg-[#FFF1E6]",
    titleClass: "text-[#1F2937]",
  },
] as const;

export default function HomeApps() {
  return (
    <section className="mx-auto mt-8 w-full max-w-6xl sm:mt-12 lg:mt-16" aria-labelledby="home-apps-heading">
      <h2 id="home-apps-heading" className="px-1 text-sm font-medium text-zinc-700">
        Apps
      </h2>
      <div className="mt-3 grid grid-cols-2 justify-items-stretch gap-3 md:grid-cols-3">
        {APPS.map((app) => (
          <HomeCtaLink
            key={app.href}
            href={app.href}
            surface={app.surface}
            className={`relative flex min-h-[8.5rem] flex-col rounded-2xl border p-4 text-left shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${app.tint}`}
          >
            <Image
              src={app.icon}
              alt=""
              width={56}
              height={56}
              loading="lazy"
              fetchPriority="low"
              unoptimized
              className="absolute left-4 top-2 z-10 h-14 w-14 object-contain object-left"
            />
            <span aria-hidden className="h-10" />
            <span className={`mt-3 text-base font-medium leading-tight ${"titleClass" in app ? app.titleClass : "text-zinc-900"}`}>{app.title}</span>
            <span className="mt-1 text-sm leading-snug text-zinc-500">{app.description}</span>
          </HomeCtaLink>
        ))}
      </div>
    </section>
  );
}
