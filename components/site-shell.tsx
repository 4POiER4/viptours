import { NavDisclosure } from "./nav-disclosure";

const primaryLinks = [
  ["Туры", "/tours"], ["Автобусные туры", "/bus-tours"], ["Авиабилеты", "/flights"],
  ["Отели", "/hotels"], ["Экскурсии", "/excursions"],
] as const;
const secondaryLinks = [
  ["Индивидуальные туры", "/custom-travel"], ["Визы", "/visas"], ["Переводы", "/translations"],
  ["Страхование", "/insurance"], ["Мероприятия", "/events"], ["О компании", "/about"],
] as const;
const contactLink = ["Контакты", "/contacts"] as const;
const agencyLink = ["Агентствам", "/agents"] as const;
const mobileLinks = [...primaryLinks, ...secondaryLinks, contactLink, agencyLink];

function Brand() {
  return (
    <a className="brand" href="/" aria-label="VIP TOURS Travel — главная">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.webp" alt="" width={49} height={49} />
      <span><strong>VIP TOURS</strong><small>TRAVEL</small></span>
    </a>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Основное меню">
          {primaryLinks.map(([name, href]) => <a key={href} href={href}>{name}</a>)}
          <NavDisclosure links={secondaryLinks} />
          <a href={contactLink[1]}>{contactLink[0]}</a>
        </nav>
        <a className="agency-link" href={agencyLink[1]}>{agencyLink[0]}</a>
        <NavDisclosure links={mobileLinks} mobile />
      </div>
    </header>
  );
}

export function SiteFooter({pages}:{pages:{title:string;slug:string}[]}) {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Brand />
        <nav aria-label="Информация">
          <a href="/about">О компании</a><a href="/promotions">Акции</a>
          {pages.map(page=><a href={"/info/"+page.slug} key={page.slug}>{page.title}</a>)}
          <a href="/reviews">Отзывы</a><a href="/contacts">Контакты</a><a href="/privacy">Данные на стенде</a>
        </nav>
        <p>Тестовый стенд.<br />Предложения и цены демонстрационные.</p>
      </div>
    </footer>
  );
}
