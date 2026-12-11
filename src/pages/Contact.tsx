const WHATSAPP_NUMBER = "5513982032534";

export default function Contact() {
  return (
    <section className="container contact-page">
      <header className="contact-heading">
        <span className="tag">DisplayJá</span>
        <h1>Contato</h1>
        <p className="lead">
          Fale com a gente. Estamos à disposição para ajudar.
        </p>
      </header>

      <div className="contact-card">
        <div className="contact-item">
          <span className="contact-icon" aria-hidden="true">✉️</span>
          <div>
            <h2>E-mail</h2>
            <a href="mailto:contato@displayja.com.br">contato@displayja.com.br</a>
          </div>
        </div>

        <div className="contact-item">
          <span className="contact-icon" aria-hidden="true">💬</span>
          <div>
            <h2>WhatsApp</h2>
            <p>(13) 98203-2534</p>
            <a
              className="btn contact-whatsapp"
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noreferrer"
            >
              Conversar pelo WhatsApp
            </a>
          </div>
        </div>

        <div className="contact-item">
          <span className="contact-icon" aria-hidden="true">🏢</span>
          <div>
            <h2>CNPJ</h2>
            <p>64.465.357/0001-28</p>
          </div>
        </div>
      </div>
    </section>
  );
}
