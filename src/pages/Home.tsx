import { Link } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import DisplayPreview from "../components/DisplayPreview";
import { brl } from "../lib/format";

export default function Home() {
  const designs = useQuery(api.designs.list);

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div>
            <h1>Displays com QR code e NFC com a cara do seu negócio</h1>
            <p className="lead">
              Escolha um modelo, envie sua logo e pague com Mercado Pago. O QR code é
              dinâmico: você troca o destino quando quiser, sem reimprimir.
            </p>
            <a className="btn" href="#modelos">
              Ver modelos
            </a>
          </div>
          <div className="hero-card">
            <DisplayPreview
              designKey="foodtruck"
              businessName="Seu Negócio"
              tagline="Peça pelo celular"
              callToAction="Escaneie e peça"
              primaryColor="#e8590c"
              secondaryColor="#ffd43b"
              qrUrl="https://exemplo.com/q/demo"
              withNfc
            />
          </div>
        </div>
      </section>

      <section id="modelos" className="container">
        <h2>Biblioteca de modelos</h2>
        {designs === undefined && <p>Carregando modelos…</p>}
        {designs && designs.length === 0 && (
          <p className="notice">
            Nenhum modelo cadastrado ainda. Rode <code>npx convex run designs:seed</code>.
          </p>
        )}
        <div className="grid">
          {designs?.map((d) => (
            <article key={d._id} className="card">
              <DisplayPreview
                designKey={d.key}
                businessName="Seu Negócio"
                tagline="Peça pelo celular"
                callToAction="Escaneie e peça"
                primaryColor="#1c7ed6"
                secondaryColor="#ffd43b"
                qrUrl="https://exemplo.com/q/demo"
              />
              <div className="card-body">
                <span className="tag">{d.category}</span>
                <h3>{d.name}</h3>
                <p>{d.description}</p>
                <p className="price">
                  A partir de <strong>{brl(d.priceCents)}</strong>
                </p>
                <Link className="btn" to={`/personalizar/${d.key}`}>
                  Personalizar
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="como-funciona" className="container">
        <h2>Como funciona</h2>
        <ol className="steps">
          <li>
            <strong>Escolha e personalize.</strong> Cores, textos e logo, com
            pré-visualização na hora.
          </li>
          <li>
            <strong>Pague com Mercado Pago.</strong> Pix, cartão ou boleto.
          </li>
          <li>
            <strong>Receba e atualize quando quiser.</strong> Pelo link do seu pedido você
            envia arquivos e muda o destino do QR code e da tag NFC.
          </li>
        </ol>
      </section>
    </>
  );
}
