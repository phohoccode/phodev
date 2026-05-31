interface SellerStatCardProps {
  label: string;
  value: string | number;
  tone?: 'yellow' | 'blue' | 'pink' | 'green';
}

const tones = {
  yellow: 'bg-acid',
  blue: 'bg-cyber',
  pink: 'bg-punch',
  green: 'bg-grass',
};

export function SellerStatCard({ label, value, tone = 'yellow' }: SellerStatCardProps) {
  return (
    <div className={`border-2 border-black ${tones[tone]} p-4 shadow-brutal`}>
      <p className="text-xs font-black uppercase text-black">{label}</p>
      <p className="mt-2 text-3xl font-black text-black">{value}</p>
    </div>
  );
}
