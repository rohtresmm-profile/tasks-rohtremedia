"use client";

// The four-squares button in the top bar: jump between RohTre Media's own
// sites, like Atlassian's app switcher. Add more sites to APPS below.
// Logos are the sites' own icons, copied into public/apps/.
import { LogoMark } from "@/components/brand";
import { IconApps, IconExternal } from "@/components/icons";
import { IconButton } from "@/components/ui/core/icon-button";
import { Menu, MenuItem, MenuLabel } from "@/components/ui/core/menu";

const APPS = [
  { name: "RohTre Employee", note: "Employee portal", href: "https://employee.rohtremedia.com/login", logo: "/apps/employee.svg" },
  { name: "RohTre Vault", note: "Vault", href: "https://vault.rohtremedia.com/", logo: "/apps/vault.svg" },
  { name: "Neal Guides", note: "Guides", href: "https://nealguides.rohtremedia.com/", logo: "/apps/nealguides.png" },
  { name: "RohTre Media", note: "Company website", href: "https://rohtremedia.com/", logo: "/apps/rohtremedia.svg" },
  { name: "RohTre Seller", note: "Seller", href: "https://seller.rohtremedia.com/", logo: "/apps/seller.svg" },
];

export function AppSwitcher() {
  return (
    <Menu label="RohTre Media apps" size="md" trigger={<IconButton size="md" label="RohTre Media apps" icon={<IconApps size={18} />} />}>
      <MenuLabel>You are in</MenuLabel>
      <div className="ui-row sh-here" role="presentation">
        <span className="ui-row-media"><LogoMark size={28} /></span>
        <span className="ui-row-text"><span>Rohtrello</span><small>Video task boards</small></span>
      </div>
      <MenuLabel>RohTre Media</MenuLabel>
      {APPS.map((a) => (
        // eslint-disable-next-line @next/next/no-img-element
        <MenuItem key={a.href} href={a.href} newTab note={`${a.note} · ${new URL(a.href).host}`} media={<img src={a.logo} alt="" width={28} height={28} />} end={<IconExternal size={16} />}>
          {a.name}
        </MenuItem>
      ))}
    </Menu>
  );
}
