"use client";

// The four-squares button in the top bar: jump between RohTre Media's own
// sites, like Atlassian's app switcher. Add more sites to APPS below.
// Logos are the sites' own icons, copied into public/apps/.
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/brand";
import { IconApps, IconExternal } from "@/components/icons";

const APPS = [
  { name: "RohTre Media", note: "Company website", href: "https://rohtremedia.com/", logo: "/apps/rohtremedia.svg" },
  { name: "RohTre Vault", note: "Vault", href: "https://vault.rohtremedia.com/", logo: "/apps/vault.svg" },
  { name: "RohTre Seller", note: "Seller", href: "https://seller.rohtremedia.com/", logo: "/apps/seller.svg" },
];

export function AppSwitcher() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="apps" ref={box}>
      <button type="button" className={`topbar-menu${open ? " is-on" : ""}`} aria-label="RohTre Media apps" aria-expanded={open} title="RohTre Media apps"
        onClick={() => setOpen((v) => !v)}>
        <IconApps size={20} />
      </button>
      {open && (
        <div className="apps-pop" role="menu" aria-label="RohTre Media apps">
          <p className="apps-label">You are in</p>
          <div className="apps-item apps-current">
            <LogoMark size={34} />
            <span><b>Rohtrello</b><small>Video task boards</small></span>
          </div>
          <p className="apps-label">RohTre Media</p>
          {APPS.map((a) => (
            <a key={a.href} href={a.href} target="_blank" rel="noopener noreferrer" className="apps-item" role="menuitem" onClick={() => setOpen(false)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.logo} alt="" width={34} height={34} />
              <span><b>{a.name}</b><small>{a.note} · {new URL(a.href).host}</small></span>
              <IconExternal size={15} className="apps-ext" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
