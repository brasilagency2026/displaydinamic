const foodProntoApps = [
  {
    icon: "🚚",
    title: "Food Trucks",
    description:
      "Solução completa para food trucks ambulantes: cardápio digital via QR Code, pedidos por celular, gestão de filas e pagamentos sem maquininhas.",
    url: "https://www.foodpronto.com.br/",
    label: "foodpronto.com.br",
  },
  {
    icon: "🏖️",
    title: "Quiosques de Praia",
    description:
      "Feito para quiosques à beira-mar: pedidos na areia, cardápio sul-americano e atendimento ágil sem papel.",
    url: "https://quiosquepraia.com/",
    label: "quiosquepraia.com",
  },
  {
    icon: "🛵",
    title: "Delivery de Restaurantes",
    description:
      "Plataforma de delivery próprio para restaurantes: aceite pedidos online, gerencie entregas e venda sem depender de grandes marketplaces.",
    url: "https://delivery.foodpronto.com.br/",
    label: "delivery.foodpronto.com.br",
  },
  {
    icon: "📱",
    title: "Cardápio Digital & Gestão",
    description:
      "Menu digital com QR Code, NFC e link direto, além de gestão completa de mesas, comandas, cozinha (KDS) e relatórios de vendas.",
    url: "https://cardapio.foodpronto.com.br/",
    label: "cardapio.foodpronto.com.br",
  },
];

export default function About() {
  return (
    <section className="container about-page">
      <header className="about-heading">
        <span className="tag">FoodPronto</span>
        <h1>Quem somos</h1>
        <p className="lead">
          A DisplayJá faz parte do ecossistema FoodPronto, que reúne soluções
          digitais para simplificar o atendimento e impulsionar negócios de
          alimentação.
        </p>
        <p>
          Cada aplicação do ecossistema foi pensada para uma necessidade
          diferente do setor: do atendimento em food trucks e quiosques ao
          delivery próprio e à gestão de restaurantes.
        </p>
      </header>

      <div className="about-app-grid">
        {foodProntoApps.map((app) => (
          <article className="about-app-card" key={app.title}>
            <span className="about-app-icon" aria-hidden="true">{app.icon}</span>
            <h2>{app.title}</h2>
            <p>{app.description}</p>
            <a href={app.url} target="_blank" rel="noreferrer">
              Conheça {app.label} <span aria-hidden="true">↗</span>
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
