/** Partial starter glossary for smaller target markets. These locales remain Preview. */
const KEYS = ['Language','Sign in','Sign out','Sales','Orders','Menu','Settings',
  'Checkout','Back','Total','Welcome','Start ordering','Cash','Card','Cancel','Confirm'];
const DRAFT: Record<string, string> = {
  is: 'Tungumál|Skrá inn|Skrá út|Sala|Pantanir|Matseðill|Stillingar|Greiðsla|Til baka|Samtals|Velkomin|Hefja pöntun|Reiðufé|Kort|Hætta við|Staðfesta',
  sk: 'Jazyk|Prihlásiť sa|Odhlásiť sa|Predaj|Objednávky|Jedálny lístok|Nastavenia|Platba|Späť|Spolu|Vitajte|Začať objednávku|Hotovosť|Karta|Zrušiť|Potvrdiť',
  hu: 'Nyelv|Bejelentkezés|Kijelentkezés|Értékesítés|Rendelések|Étlap|Beállítások|Fizetés|Vissza|Összesen|Üdvözöljük|Rendelés indítása|Készpénz|Kártya|Mégse|Megerősítés',
  bg: 'Език|Вход|Изход|Продажби|Поръчки|Меню|Настройки|Плащане|Назад|Общо|Добре дошли|Започнете поръчка|В брой|Карта|Отказ|Потвърди',
  hr: 'Jezik|Prijava|Odjava|Prodaja|Narudžbe|Jelovnik|Postavke|Plaćanje|Natrag|Ukupno|Dobro došli|Započni narudžbu|Gotovina|Kartica|Odustani|Potvrdi',
  sl: 'Jezik|Prijava|Odjava|Prodaja|Naročila|Meni|Nastavitve|Plačilo|Nazaj|Skupaj|Dobrodošli|Začni naročanje|Gotovina|Kartica|Prekliči|Potrdi',
  et: 'Keel|Logi sisse|Logi välja|Müük|Tellimused|Menüü|Seaded|Maksmine|Tagasi|Kokku|Tere tulemast|Alusta tellimist|Sularaha|Kaart|Tühista|Kinnita',
  lv: 'Valoda|Pieteikties|Izrakstīties|Pārdošana|Pasūtījumi|Ēdienkarte|Iestatījumi|Maksājums|Atpakaļ|Kopā|Laipni lūdzam|Sākt pasūtījumu|Skaidra nauda|Karte|Atcelt|Apstiprināt',
  lt: 'Kalba|Prisijungti|Atsijungti|Pardavimai|Užsakymai|Meniu|Nustatymai|Mokėjimas|Atgal|Iš viso|Sveiki atvykę|Pradėti užsakymą|Grynieji|Kortelė|Atšaukti|Patvirtinti',
  ca: 'Idioma|Inicia la sessió|Tanca la sessió|Vendes|Comandes|Carta|Configuració|Pagament|Enrere|Total|Benvingut|Comença la comanda|Efectiu|Targeta|Cancel·la|Confirma',
  lb: 'Sprooch|Umellen|Ofmellen|Verkaf|Bestellungen|Menü|Astellungen|Bezuelen|Zréck|Total|Wëllkomm|Bestellung starten|Boergeld|Kaart|Ofbriechen|Bestätegen',
};
export const marketBasics: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.fromEntries(
  Object.entries(DRAFT).map(([locale, line]) => {
    const values = line.split('|');
    if (values.length !== KEYS.length) throw new Error(`marketBasics ${locale}: invalid length`);
    return [locale, Object.fromEntries(KEYS.map((key, index) => [key, values[index]]))];
  })
);
export const marketBasicKeys = KEYS;
