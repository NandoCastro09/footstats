import { Link, NavLink } from "react-router-dom";
import Logo from "../Logo";
import { cn } from "../../lib/cn";
import LeagueSelect from "./LeagueSelect";
import { navLinks } from "./navLinks";
import AccountMenu from "../../auth/AccountMenu";

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    "relative flex h-full min-h-touch items-center px-1 text-[15px] transition-colors",
    "after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:rounded-t-sm after:content-['']",
    isActive
      ? "font-semibold text-ink after:bg-lime"
      : "font-medium text-muted after:bg-transparent hover:text-ink"
  );
}

export default function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex min-h-[72px] max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-2 lg:py-0">
        <Link
          to="/"
          aria-label="FootStats, página inicial"
          className="flex min-h-touch shrink-0 items-center rounded-control"
        >
          <Logo />
        </Link>

        <nav aria-label="Principal" className="hidden self-stretch lg:block">
          <ul className="flex h-full gap-7">
            {navLinks.map((link) => (
              <li key={link.to} className="h-full">
                <NavLink to={link.to} end={link.end} className={navLinkClass}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex w-full min-w-0 items-center justify-end gap-3 sm:w-auto sm:flex-1 lg:flex-none">
          <LeagueSelect className="min-w-0 max-w-sm flex-1 lg:w-72 lg:flex-none" />
          <AccountMenu className="shrink-0" />
        </div>
      </div>
    </header>
  );
}
