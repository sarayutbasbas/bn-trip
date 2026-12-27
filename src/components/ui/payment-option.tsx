import { CardBrandLogo, type PaymentCard } from "../bn-trip-app";
import { AnimalAvatar } from "./animal-avatar";

type Card = Pick<PaymentCard,"id"|"nickname"|"last_four"|"owner_id"|"owner_email"|"owner_avatar_url"> & {brand?:PaymentCard["brand"]};

export function PaymentOption({card}:{card:Card}) {
  return <span className="expense-payment-option wallet-face">
    <CardBrandLogo brand={card.brand} />
    <span className="payment-copy"><b>{card.nickname}</b><small>•••• {card.last_four}</small></span>
    <span className="payment-owner">
      {card.owner_avatar_url ? <img src={card.owner_avatar_url} alt="" /> : <AnimalAvatar id={card.owner_id || card.owner_email || card.id} />}
    </span>
  </span>;
}

export function CashOption({title="เงินสด",description="ใช้ร่วมกันในทริป"}:{title?:string;description?:string}) {
  return <span className="expense-payment-option wallet-face cash-face">
    <span className="payment-copy"><b>{title}</b><small>{description}</small></span>
    <svg viewBox="0 0 98 60" width="78" aria-hidden="true">
      <g transform="rotate(-12 50 32)">
        <rect x="4" y="6" width="74" height="39" rx="5" fill="#89dbaf"/>
        <rect x="10" y="12" width="74" height="39" rx="5" fill="#278369" stroke="#a7eed3" strokeWidth="2"/>
        <path d="M23 16H71Q71 23 79 23V40Q71 40 71 47H23Q23 40 15 40V23Q23 23 23 16" fill="#aae7ba"/>
        <circle cx="47" cy="31" r="13" fill="#23876c"/><text x="47" y="37" textAnchor="middle" fill="white" fontSize="17">฿</text>
      </g>
      <circle cx="79" cy="42" r="12" fill="#efaf49" stroke="#ffdf8f" strokeWidth="4"/>
    </svg>
  </span>
}
