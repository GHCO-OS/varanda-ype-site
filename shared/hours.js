// Horários do Varanda Ypê — única fonte de verdade para o selo
// "Aberto agora / Fechado agora" da home. São os mesmos horários exibidos
// em /horarios/ e no rodapé; mudar aqui muda o selo e os testes juntos.
// Dias: 0 = domingo ... 6 = sábado. Horas em minutos desde a meia-noite,
// sempre no horário local do navegador (o restaurante é local, não há fuso).
export const SERVICE_WINDOWS = [
  // Almoço presencial: sábado e domingo, 11h às 15h.
  { service: "lunch", label: "Almoço presencial", days: [0, 6], open: 11 * 60, close: 15 * 60, closesLabel: "15h" },
  // Jantar presencial: quarta a sábado, 18h às 22h30.
  { service: "dinner", label: "Jantar presencial", days: [3, 4, 5, 6], open: 18 * 60, close: 22 * 60 + 30, closesLabel: "22h30" },
  // Marmitaria / rotisseria: segunda 11h às 14h; terça a domingo, 11h às 14h30
  // (mesmo horário do site, /horarios/ e rodapé — fix de 2026-12-07 na main).
  { service: "marmitaria", label: "Marmitaria", days: [1], open: 11 * 60, close: 14 * 60, closesLabel: "14h" },
  { service: "marmitaria", label: "Marmitaria", days: [0, 2, 3, 4, 5, 6], open: 11 * 60, close: 14 * 60 + 30, closesLabel: "14h30" },
  // Delivery — segunda: 11h às 14h.
  { service: "delivery", label: "Delivery", days: [1], open: 11 * 60, close: 14 * 60, closesLabel: "14h" },
  // Delivery — terça a quinta: 11h às 14h30 e 18h às 22h.
  { service: "delivery", label: "Delivery", days: [2, 3, 4], open: 11 * 60, close: 14 * 60 + 30, closesLabel: "14h30" },
  { service: "delivery", label: "Delivery", days: [2, 3, 4], open: 18 * 60, close: 22 * 60, closesLabel: "22h" },
  // Delivery — sexta e sábado: 11h às 14h30 e 18h às 22h30.
  { service: "delivery", label: "Delivery", days: [5, 6], open: 11 * 60, close: 14 * 60 + 30, closesLabel: "14h30" },
  { service: "delivery", label: "Delivery", days: [5, 6], open: 18 * 60, close: 22 * 60 + 30, closesLabel: "22h30" },
  // Delivery — domingo: 11h às 15h.
  { service: "delivery", label: "Delivery", days: [0], open: 11 * 60, close: 15 * 60, closesLabel: "15h" },
];

const DAY_NAMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

function minutesOf(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function openLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours}h${rest ? String(rest).padStart(2, "0") : ""}`;
}

// Estado da casa num instante: { open, services, closesLabel, detail }.
// "Aberto" usa o fechamento mais tarde entre os serviços abertos (a casa
// segue aberta enquanto qualquer serviço estiver aberto). "Fechado" procura
// a próxima abertura de hoje até 6 dias à frente.
export function getOpenStatus(now = new Date()) {
  const day = now.getDay();
  const mins = minutesOf(now);

  const openNow = SERVICE_WINDOWS.filter(
    (window) => window.days.includes(day) && mins >= window.open && mins < window.close,
  );
  if (openNow.length > 0) {
    const lastToClose = openNow.reduce((a, b) => (a.close >= b.close ? a : b));
    return {
      open: true,
      services: [...new Set(openNow.map((window) => window.label))],
      closesLabel: lastToClose.closesLabel,
      detail: `Aberto agora · fecha às ${lastToClose.closesLabel}`,
    };
  }

  for (let offset = 0; offset < 7; offset += 1) {
    const nextDay = (day + offset) % 7;
    const upcoming = SERVICE_WINDOWS.filter(
      (window) => window.days.includes(nextDay) && (offset > 0 || window.open > mins),
    ).sort((a, b) => a.open - b.open);
    if (upcoming.length > 0) {
      const next = upcoming[0];
      const when = offset === 0 ? "hoje" : offset === 1 ? "amanhã" : DAY_NAMES[nextDay];
      return {
        open: false,
        services: [],
        closesLabel: null,
        detail: `Fechado agora · abre ${when} às ${openLabel(next.open)}`,
      };
    }
  }

  return { open: false, services: [], closesLabel: null, detail: "Fechado agora" };
}
