/**
 * Draft UI phrase pack for target markets (not professionally reviewed).
 * Values are only for interface labels. Never machine-translate SKUs, customer
 * notes, staff names, receipt tax descriptions or signed order payloads.
 * Coverage is intentionally partial. The translation QA gate is documented.
 */
import { marketExtra } from './market-extra';
import { marketBasics } from './market-basics';

const KEYS = [
  'Language', 'Sign in', 'Sign out', 'Sales', 'Orders', 'Menu', 'Settings',
  'Checkout', 'Back', 'Ready', 'Total', 'Cash', 'Card', 'Cancel', 'Confirm',
  'Search', 'Start', 'Done', 'Sold out', 'Available', 'Branch', 'Station',
  'Dine in', 'Takeaway', 'Customer', 'Password', 'Email', 'Kiosk',
  'Kitchen Display', 'Offline', 'Online', 'New order', 'Your order',
] as const;

// The array order must match KEYS; checked by scripts/verify-locales.mjs.
const DRAFT: Record<string, string> = {
  vi: 'Ngôn ngữ|Đăng nhập|Đăng xuất|Bán hàng|Đơn hàng|Thực đơn|Cài đặt|Thanh toán|Quay lại|Sẵn sàng|Tổng cộng|Tiền mặt|Thẻ|Hủy|Xác nhận|Tìm kiếm|Bắt đầu|Hoàn thành|Hết hàng|Còn hàng|Chi nhánh|Trạm|Dùng tại quán|Mang đi|Khách hàng|Mật khẩu|Email|Kiosk|Màn hình bếp|Ngoại tuyến|Trực tuyến|Đơn mới|Đơn hàng của bạn',
  'zh-Hans': '语言|登录|退出登录|销售|订单|菜单|设置|结账|返回|已就绪|总计|现金|银行卡|取消|确认|搜索|开始|完成|售罄|有货|分店|工作站|堂食|外带|顾客|密码|电子邮箱|自助点餐机|厨房显示屏|离线|在线|新订单|您的订单',
  'zh-Hant': '語言|登入|登出|銷售|訂單|菜單|設定|結帳|返回|可出餐|總計|現金|信用卡|取消|確認|搜尋|開始|完成|售罄|有貨|分店|工作站|內用|外帶|顧客|密碼|電子郵件|自助點餐機|廚房顯示系統|離線|線上|新訂單|您的訂單',
  ja: '言語|ログイン|ログアウト|販売|注文|メニュー|設定|お会計|戻る|準備完了|合計|現金|カード|キャンセル|確認|開始|開始|完了|売り切れ|販売中|店舗|調理ステーション|店内飲食|持ち帰り|お客様|パスワード|メール|セルフ注文端末|キッチンディスプレイ|オフライン|オンライン|新しい注文|ご注文',
  ko: '언어|로그인|로그아웃|판매|주문|메뉴|설정|결제|뒤로|준비 완료|합계|현금|카드|취소|확인|검색|시작|완료|품절|판매 가능|지점|작업대|매장 식사|포장|고객|비밀번호|이메일|셀프 주문 키오스크|주방 디스플레이|오프라인|온라인|새 주문|내 주문',
  fr: 'Langue|Connexion|Déconnexion|Ventes|Commandes|Carte|Paramètres|Paiement|Retour|Prêt|Total|Espèces|Carte bancaire|Annuler|Confirmer|Rechercher|Démarrer|Terminé|Épuisé|Disponible|Établissement|Poste|Sur place|À emporter|Client|Mot de passe|E-mail|Borne de commande|Écran de cuisine|Hors ligne|En ligne|Nouvelle commande|Votre commande',
  de: 'Sprache|Anmelden|Abmelden|Verkauf|Bestellungen|Speisekarte|Einstellungen|Bezahlen|Zurück|Bereit|Gesamt|Bargeld|Karte|Abbrechen|Bestätigen|Suchen|Starten|Fertig|Ausverkauft|Verfügbar|Filiale|Station|Hier essen|Zum Mitnehmen|Kunde|Passwort|E-Mail|Bestellterminal|Küchenanzeige|Offline|Online|Neue Bestellung|Ihre Bestellung',
  es: 'Idioma|Iniciar sesión|Cerrar sesión|Ventas|Pedidos|Menú|Configuración|Pagar|Volver|Listo|Total|Efectivo|Tarjeta|Cancelar|Confirmar|Buscar|Iniciar|Terminado|Agotado|Disponible|Sucursal|Estación|Para comer aquí|Para llevar|Cliente|Contraseña|Correo electrónico|Quiosco de pedidos|Pantalla de cocina|Sin conexión|En línea|Nuevo pedido|Tu pedido',
  it: 'Lingua|Accedi|Esci|Vendite|Ordini|Menu|Impostazioni|Pagamento|Indietro|Pronto|Totale|Contanti|Carta|Annulla|Conferma|Cerca|Avvia|Completato|Esaurito|Disponibile|Filiale|Postazione|Consumazione sul posto|Da asporto|Cliente|Password|Email|Chiosco self-service|Schermo cucina|Offline|Online|Nuovo ordine|Il tuo ordine',
  pt: 'Idioma|Entrar|Sair|Vendas|Pedidos|Menu|Definições|Pagamento|Voltar|Pronto|Total|Dinheiro|Cartão|Cancelar|Confirmar|Pesquisar|Iniciar|Concluído|Esgotado|Disponível|Filial|Estação|Comer no local|Para levar|Cliente|Palavra-passe|E-mail|Quiosque de pedidos|Ecrã da cozinha|Offline|Online|Novo pedido|O seu pedido',
  nl: 'Taal|Inloggen|Uitloggen|Verkoop|Bestellingen|Menu|Instellingen|Afrekenen|Terug|Gereed|Totaal|Contant|Kaart|Annuleren|Bevestigen|Zoeken|Starten|Gereed|Uitverkocht|Beschikbaar|Vestiging|Station|Hier eten|Afhalen|Klant|Wachtwoord|E-mail|Bestelzuil|Keukenscherm|Offline|Online|Nieuwe bestelling|Uw bestelling',
  sv: 'Språk|Logga in|Logga ut|Försäljning|Beställningar|Meny|Inställningar|Betala|Tillbaka|Klar|Totalt|Kontant|Kort|Avbryt|Bekräfta|Sök|Starta|Klart|Slutsåld|Tillgänglig|Filial|Station|Äta här|Ta med|Kund|Lösenord|E-post|Beställningskiosk|Köksskärm|Offline|Online|Ny beställning|Din beställning',
  da: 'Sprog|Log ind|Log ud|Salg|Ordrer|Menu|Indstillinger|Betaling|Tilbage|Klar|I alt|Kontant|Kort|Annuller|Bekræft|Søg|Start|Færdig|Udsolgt|Tilgængelig|Filial|Station|Spis her|Takeaway|Kunde|Adgangskode|E-mail|Bestillingskiosk|Køkkenskærm|Offline|Online|Ny ordre|Din ordre',
  nb: 'Språk|Logg inn|Logg ut|Salg|Bestillinger|Meny|Innstillinger|Betaling|Tilbake|Klar|Totalt|Kontant|Kort|Avbryt|Bekreft|Søk|Start|Ferdig|Utsolgt|Tilgjengelig|Filial|Stasjon|Spis her|Ta med|Kunde|Passord|E-post|Bestillingskiosk|Kjøkkenskjerm|Frakoblet|Tilkoblet|Ny bestilling|Din bestilling',
  fi: 'Kieli|Kirjaudu sisään|Kirjaudu ulos|Myynti|Tilaukset|Ruokalista|Asetukset|Maksu|Takaisin|Valmis|Yhteensä|Käteinen|Kortti|Peruuta|Vahvista|Hae|Aloita|Valmis|Loppuunmyyty|Saatavilla|Toimipiste|Asema|Syö täällä|Mukaan|Asiakas|Salasana|Sähköposti|Itsepalvelukioski|Keittiönäyttö|Offline|Online|Uusi tilaus|Tilauksesi',
  pl: 'Język|Zaloguj się|Wyloguj się|Sprzedaż|Zamówienia|Menu|Ustawienia|Płatność|Wstecz|Gotowe|Razem|Gotówka|Karta|Anuluj|Potwierdź|Szukaj|Rozpocznij|Zakończono|Wyprzedane|Dostępne|Oddział|Stanowisko|Na miejscu|Na wynos|Klient|Hasło|E-mail|Kiosk zamówień|Ekran kuchenny|Offline|Online|Nowe zamówienie|Twoje zamówienie',
  tr: 'Dil|Giriş yap|Çıkış yap|Satışlar|Siparişler|Menü|Ayarlar|Ödeme|Geri|Hazır|Toplam|Nakit|Kart|İptal|Onayla|Ara|Başlat|Tamamlandı|Tükendi|Mevcut|Şube|İstasyon|İçeride|Paket servis|Müşteri|Şifre|E-posta|Sipariş kiosku|Mutfak ekranı|Çevrimdışı|Çevrimiçi|Yeni sipariş|Siparişiniz',
  ar: 'اللغة|تسجيل الدخول|تسجيل الخروج|المبيعات|الطلبات|القائمة|الإعدادات|الدفع|رجوع|جاهز|الإجمالي|نقدًا|بطاقة|إلغاء|تأكيد|بحث|بدء|تم|نفدت الكمية|متوفر|الفرع|المحطة|تناول هنا|سفري|العميل|كلمة المرور|البريد الإلكتروني|كشك الطلب الذاتي|شاشة المطبخ|غير متصل|متصل|طلب جديد|طلبك',
  he: 'שפה|כניסה|יציאה|מכירות|הזמנות|תפריט|הגדרות|תשלום|חזרה|מוכן|סך הכול|מזומן|כרטיס|ביטול|אישור|חיפוש|התחל|הושלם|אזל מהמלאי|זמין|סניף|עמדה|ישיבה במקום|טייק אוויי|לקוח|סיסמה|דוא״ל|עמדת הזמנה|מסך מטבח|לא מקוון|מקוון|הזמנה חדשה|ההזמנה שלך',
  ru: 'Язык|Войти|Выйти|Продажи|Заказы|Меню|Настройки|Оплата|Назад|Готово|Итого|Наличные|Карта|Отмена|Подтвердить|Поиск|Начать|Готово|Нет в наличии|Доступно|Филиал|Станция|В зале|С собой|Клиент|Пароль|Эл. почта|Киоск самообслуживания|Экран кухни|Не в сети|В сети|Новый заказ|Ваш заказ',
  uk: 'Мова|Увійти|Вийти|Продажі|Замовлення|Меню|Налаштування|Оплата|Назад|Готово|Разом|Готівка|Картка|Скасувати|Підтвердити|Пошук|Почати|Завершено|Немає в наявності|Доступно|Філія|Станція|У закладі|Із собою|Клієнт|Пароль|Електронна пошта|Кіоск самообслуговування|Кухонний екран|Офлайн|Онлайн|Нове замовлення|Ваше замовлення',
  th: 'ภาษา|เข้าสู่ระบบ|ออกจากระบบ|ยอดขาย|คำสั่งซื้อ|เมนู|การตั้งค่า|ชำระเงิน|กลับ|พร้อมเสิร์ฟ|รวม|เงินสด|บัตร|ยกเลิก|ยืนยัน|ค้นหา|เริ่ม|เสร็จสิ้น|สินค้าหมด|มีสินค้า|สาขา|สถานี|ทานที่ร้าน|ซื้อกลับบ้าน|ลูกค้า|รหัสผ่าน|อีเมล|ตู้สั่งอาหาร|จอแสดงผลครัว|ออฟไลน์|ออนไลน์|คำสั่งซื้อใหม่|คำสั่งซื้อของคุณ',
  id: 'Bahasa|Masuk|Keluar|Penjualan|Pesanan|Menu|Pengaturan|Pembayaran|Kembali|Siap|Total|Tunai|Kartu|Batal|Konfirmasi|Cari|Mulai|Selesai|Habis|Tersedia|Cabang|Stasiun|Makan di tempat|Bawa pulang|Pelanggan|Kata sandi|Email|Kios pemesanan|Layar dapur|Offline|Online|Pesanan baru|Pesanan Anda',
  ms: 'Bahasa|Log masuk|Log keluar|Jualan|Pesanan|Menu|Tetapan|Pembayaran|Kembali|Sedia|Jumlah|Tunai|Kad|Batal|Sahkan|Cari|Mula|Selesai|Habis|Tersedia|Cawangan|Stesen|Makan di sini|Bawa pulang|Pelanggan|Kata laluan|E-mel|Kiosk pesanan|Paparan dapur|Luar talian|Dalam talian|Pesanan baharu|Pesanan anda',
  hi: 'भाषा|लॉग इन|लॉग आउट|बिक्री|ऑर्डर|मेन्यू|सेटिंग्स|भुगतान|वापस|तैयार|कुल|नकद|कार्ड|रद्द करें|पुष्टि करें|खोजें|शुरू करें|पूरा हुआ|बिक गया|उपलब्ध|शाखा|स्टेशन|यहीं खाएँ|पार्सल|ग्राहक|पासवर्ड|ईमेल|ऑर्डर कियोस्क|रसोई डिस्प्ले|ऑफ़लाइन|ऑनलाइन|नया ऑर्डर|आपका ऑर्डर',
  fil: 'Wika|Mag-sign in|Mag-sign out|Benta|Mga order|Menu|Mga setting|Bayaran|Bumalik|Handa na|Kabuuan|Cash|Card|Kanselahin|Kumpirmahin|Maghanap|Simulan|Tapos na|Ubos na|Available|Sangay|Istasyon|Dito kakain|Takeout|Customer|Password|Email|Kiosk ng pag-order|Display ng kusina|Offline|Online|Bagong order|Order mo',
  cs: 'Jazyk|Přihlásit se|Odhlásit se|Prodej|Objednávky|Menu|Nastavení|Platba|Zpět|Připraveno|Celkem|Hotovost|Karta|Zrušit|Potvrdit|Hledat|Spustit|Hotovo|Vyprodáno|Dostupné|Pobočka|Stanice|Na místě|S sebou|Zákazník|Heslo|E-mail|Objednávkový kiosk|Kuchyňský displej|Offline|Online|Nová objednávka|Vaše objednávka',
  el: 'Γλώσσα|Σύνδεση|Αποσύνδεση|Πωλήσεις|Παραγγελίες|Μενού|Ρυθμίσεις|Πληρωμή|Πίσω|Έτοιμο|Σύνολο|Μετρητά|Κάρτα|Ακύρωση|Επιβεβαίωση|Αναζήτηση|Έναρξη|Ολοκληρώθηκε|Εξαντλήθηκε|Διαθέσιμο|Υποκατάστημα|Σταθμός|Εδώ|Πακέτο|Πελάτης|Κωδικός|Email|Κιόσκι παραγγελιών|Οθόνη κουζίνας|Εκτός σύνδεσης|Σε σύνδεση|Νέα παραγγελία|Η παραγγελία σας',
  ro: 'Limbă|Autentificare|Deconectare|Vânzări|Comenzi|Meniu|Setări|Plată|Înapoi|Gata|Total|Numerar|Card|Anulare|Confirmare|Caută|Începe|Finalizat|Epuizat|Disponibil|Sucursala|Stație|La masă|La pachet|Client|Parolă|E-mail|Chioșc de comenzi|Ecran bucătărie|Offline|Online|Comandă nouă|Comanda dvs.',
};

export const marketMessages: Readonly<Record<string, Readonly<Record<string, string>>>> = (() => {
  const result: Record<string, Record<string, string>> = {};
  for (const [language, values] of Object.entries(DRAFT)) {
    const parts = values.split('|');
    if (parts.length !== KEYS.length) throw new Error(`Translation bundle ${language}: ${parts.length} != ${KEYS.length}`);
    result[language] = Object.fromEntries(KEYS.map((key, index) => [key, parts[index]]));
  }
  return result;
})();

export const marketTranslationKeys = KEYS;
export function translateMarketLabel(englishLabel: string, base: string): string | undefined {
  return marketMessages[base]?.[englishLabel] ?? marketExtra[base]?.[englishLabel] ?? marketBasics[base]?.[englishLabel];
}
