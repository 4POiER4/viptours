import { serviceImageIds, serviceImageUrl, type ServiceCatalogItem } from "@/lib/service-catalog";
import { shortDate } from "@/lib/tours";

export function PublishedServices({ title, items }: { title: string; items?: ServiceCatalogItem[] }) {
  const published = items?.filter((item) => item.published);
  if (!published?.length) return null;
  return <section className="destination-section">
    <div className="section-heading"><h2>{title}</h2></div>
    <div className="tour-grid">
      {published.map((item) => {
        const [cover, ...photos] = serviceImageIds(item);
        return <article className="panel service-copy" key={item.id}>
        {cover && <a className="service-catalog-cover" href={serviceImageUrl(cover)} target="_blank" rel="noopener" aria-label={`${item.title}: открыть обложку`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="service-catalog-photo" src={serviceImageUrl(cover)} alt="" loading="lazy" />
        </a>}
        {!!photos.length && <ul className="service-catalog-thumbs" aria-label="Другие фото">
          {photos.map((id, index) => <li key={id}><a href={serviceImageUrl(id)} target="_blank" rel="noopener" aria-label={`${item.title}: открыть фото ${index + 2}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={serviceImageUrl(id)} alt="" loading="lazy" />
          </a></li>)}
        </ul>}
        <h3>{item.title}</h3>
        {item.date && <p><time dateTime={item.date}>{shortDate(item.date)}</time></p>}
        {item.location && <p>{item.location}</p>}
        {/* Preserve paragraphs without treating editor text as HTML. */}
        <p className="dialog-log">{item.description}</p>
      </article>;
      })}
    </div>
  </section>;
}
