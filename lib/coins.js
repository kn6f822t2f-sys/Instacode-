// Sortiment: Kurse kommen von Kraken, Kauf und Verkauf laufen über DFX (lizenzierter Anbieter)
export const COINS = [
  { sym: 'BTC', name: 'Bitcoin', kraken: 'XXBTZEUR', color: '#f7931a', dfx: { id: 113, unique: 'Bitcoin/BTC', buy: true, sell: true },
    about: 'Bitcoin ist die erste und größte Kryptowährung. Die Menge ist auf 21 Millionen begrenzt, Transaktionen laufen ohne Bank über ein weltweites Netzwerk.' },
  { sym: 'ETH', name: 'Ethereum', kraken: 'XETHZEUR', color: '#627eea', dfx: { id: 111, unique: 'Ethereum/ETH', buy: true, sell: true },
    about: 'Ethereum ist eine Blockchain für Anwendungen und digitale Verträge. Ether (ETH) bezahlt die Gebühren im Netzwerk.' },
  { sym: 'SOL', name: 'Solana', kraken: 'SOLEUR', color: '#9945ff', dfx: { id: 371, unique: 'Solana/SOL', buy: true, sell: false },
    about: 'Solana ist eine schnelle Blockchain mit niedrigen Gebühren, beliebt für Zahlungen, Spiele und digitale Sammlerstücke.' },
  { sym: 'BNB', name: 'BNB', kraken: 'BNBEUR', color: '#f3ba2f', dfx: { id: 112, unique: 'BinanceSmartChain/BNB', buy: true, sell: true },
    about: 'BNB ist die Währung der BNB Smart Chain und wird dort für Gebühren und Anwendungen genutzt.' },
  { sym: 'LINK', name: 'Chainlink', kraken: 'LINKEUR', color: '#2a5ada', dfx: { id: 179, unique: 'Ethereum/LINK', buy: true, sell: true },
    about: 'Chainlink liefert Blockchains Daten aus der echten Welt, zum Beispiel Kurse, und wird von vielen Anwendungen genutzt.' },
  { sym: 'USDC', name: 'USD Coin', kraken: 'USDCEUR', color: '#2775ca', dfx: { id: 145, unique: 'Ethereum/USDC', buy: true, sell: true },
    about: 'USDC ist ein Stablecoin, der an den US-Dollar gekoppelt ist. Der Wert in Euro schwankt mit dem Dollarkurs.' },
  { sym: 'USDT', name: 'Tether', kraken: 'USDTEUR', color: '#26a17b', dfx: { id: 123, unique: 'Ethereum/USDT', buy: true, sell: true },
    about: 'Tether (USDT) ist der meistgenutzte Stablecoin und an den US-Dollar gekoppelt.' },
  { sym: 'XRP', name: 'XRP', kraken: 'XXRPZEUR', color: '#23292f', dfx: null,
    about: 'XRP ist die Währung des XRP Ledger und wurde für schnelle Überweisungen zwischen Ländern entwickelt.' },
  { sym: 'ADA', name: 'Cardano', kraken: 'ADAEUR', color: '#0033ad', dfx: null,
    about: 'Cardano ist eine Blockchain, die auf wissenschaftlich geprüfte Entwicklung und Energieeffizienz setzt.' },
  { sym: 'DOGE', name: 'Dogecoin', kraken: 'XDGEUR', color: '#c2a633', dfx: null,
    about: 'Dogecoin entstand 2013 als Spaß-Währung und ist heute eine der bekanntesten Kryptowährungen.' },
];

export const BY_SYM = Object.fromEntries(COINS.map((c) => [c.sym, c]));

export const DFX_EUR = 2;
