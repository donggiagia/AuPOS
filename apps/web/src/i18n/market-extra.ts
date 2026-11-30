/** Early translations for customer-facing Kiosk and kitchen navigation.
 * Drafts for review by native speakers before enabling commercial locales.
 */
const KEYS = ['Welcome', 'Start ordering', 'Pay at cashier', 'GST included',
  'Search menu...', 'Current', 'Schedule', 'Finish', 'Configuration',
  'Staff email', 'All', 'Items', 'Home', 'Add', 'Save',
  'Place order · Pay at counter', 'No items yet', 'Payment received ✓'];
const DRAFT: Record<string, string> = {
  vi: 'Chào mừng|Bắt đầu đặt món|Thanh toán tại quầy|Đã gồm GST|Tìm món...|Hiện tại|Đặt lịch|Hoàn thành|Cấu hình|Email nhân viên|Tất cả|món|Trang chủ|Thêm|Lưu|Đặt món · Trả tại quầy|Chưa có món|Đã thanh toán ✓',
  'zh-Hans': '欢迎|开始点餐|到收银台付款|含 GST|搜索菜品...|当前|预约|已完成|配置|员工邮箱|全部|项|首页|添加|保存|下单 · 柜台付款|购物车为空|已付款 ✓',
  'zh-Hant': '歡迎|開始點餐|請至收銀台付款|已含 GST|搜尋菜品...|目前|預約|完成|設定|員工電子郵件|全部|項|首頁|新增|儲存|送出訂單 · 櫃檯付款|購物車是空的|已付款 ✓',
  ja: 'ようこそ|注文を始める|レジでお支払い|GST込み|メニューを検索...|進行中|予約|完了|設定|スタッフのメール|すべて|点|ホーム|追加|保存|注文する · レジで支払い|商品がありません|お支払い完了 ✓',
  ko: '환영합니다|주문 시작|카운터에서 결제|GST 포함|메뉴 검색...|현재|예약|완료|설정|직원 이메일|전체|개|홈|추가|저장|주문하기 · 카운터 결제|장바구니가 비어 있습니다|결제 완료 ✓',
  de: 'Willkommen|Bestellung starten|An der Kasse bezahlen|inkl. GST|Speisekarte durchsuchen...|Aktuell|Geplant|Fertig|Konfiguration|Mitarbeiter-E-Mail|Alle|Artikel|Startseite|Hinzufügen|Speichern|Bestellen · An der Kasse bezahlen|Noch keine Artikel|Zahlung erhalten ✓',
  fr: 'Bienvenue|Commencer à commander|Payer à la caisse|GST comprise|Rechercher dans le menu...|En cours|Planifié|Terminé|Configuration|E-mail du personnel|Tous|articles|Accueil|Ajouter|Enregistrer|Commander · Payer à la caisse|Aucun article|Paiement reçu ✓',
  es: 'Bienvenido|Empezar pedido|Pagar en caja|GST incluido|Buscar en el menú...|Actual|Programado|Terminado|Configuración|Correo del personal|Todos|artículos|Inicio|Añadir|Guardar|Pedir · Pagar en caja|Sin productos|Pago recibido ✓',
  it: 'Benvenuto|Inizia a ordinare|Paga alla cassa|GST inclusa|Cerca nel menu...|Attuale|Programmato|Terminato|Configurazione|Email personale|Tutti|articoli|Home|Aggiungi|Salva|Ordina · Paga alla cassa|Nessun articolo|Pagamento ricevuto ✓',
  pt: 'Bem-vindo|Começar pedido|Pagar na caixa|GST incluído|Pesquisar no menu...|Atual|Agendado|Concluído|Configuração|E-mail da equipa|Todos|itens|Início|Adicionar|Guardar|Encomendar · Pagar na caixa|Sem artigos|Pagamento recebido ✓',
  nl: 'Welkom|Begin met bestellen|Betaal bij de kassa|GST inbegrepen|Zoeken in menu...|Huidig|Gepland|Voltooid|Configuratie|E-mail personeel|Alles|artikelen|Start|Toevoegen|Opslaan|Bestellen · Betalen bij de kassa|Nog geen artikelen|Betaling ontvangen ✓',
  sv: 'Välkommen|Börja beställa|Betala i kassan|GST ingår|Sök i menyn...|Aktuella|Planerade|Klart|Konfiguration|Personalens e-post|Alla|artiklar|Hem|Lägg till|Spara|Beställ · Betala i kassan|Inga varor ännu|Betalning mottagen ✓',
  da: 'Velkommen|Start bestilling|Betal ved kassen|GST inkluderet|Søg i menuen...|Aktuel|Planlagt|Færdig|Konfiguration|Personalets e-mail|Alle|varer|Hjem|Tilføj|Gem|Bestil · Betal ved kassen|Ingen varer endnu|Betaling modtaget ✓',
  nb: 'Velkommen|Start bestilling|Betal i kassen|GST inkludert|Søk i menyen...|Nåværende|Planlagt|Ferdig|Konfigurasjon|Ansattes e-post|Alle|varer|Hjem|Legg til|Lagre|Bestill · Betal i kassen|Ingen varer ennå|Betaling mottatt ✓',
  fi: 'Tervetuloa|Aloita tilaaminen|Maksa kassalla|GST sisältyy|Hae ruokalistalta...|Nykyinen|Ajastettu|Valmis|Määritykset|Henkilöstön sähköposti|Kaikki|tuotetta|Etusivu|Lisää|Tallenna|Tilaa · Maksa kassalla|Ei vielä tuotteita|Maksu vastaanotettu ✓',
  pl: 'Witamy|Rozpocznij zamówienie|Zapłać przy kasie|GST w cenie|Szukaj w menu...|Bieżące|Zaplanowane|Zakończone|Konfiguracja|E-mail pracownika|Wszystkie|pozycje|Strona główna|Dodaj|Zapisz|Zamów · Zapłać przy kasie|Brak pozycji|Płatność otrzymana ✓',
  tr: 'Hoş geldiniz|Sipariş vermeye başla|Kasada öde|GST dahil|Menüde ara...|Mevcut|Planlanan|Tamamlanan|Yapılandırma|Personel e-postası|Tümü|ürün|Ana sayfa|Ekle|Kaydet|Sipariş ver · Kasada öde|Henüz ürün yok|Ödeme alındı ✓',
  ar: 'مرحبًا|ابدأ الطلب|ادفع عند الصندوق|شامل GST|ابحث في القائمة...|الحالية|المجدولة|المكتملة|التهيئة|بريد الموظف|الكل|عناصر|الرئيسية|إضافة|حفظ|قدّم الطلب · ادفع عند الصندوق|لا توجد أصناف|تم استلام الدفع ✓',
  he: 'ברוכים הבאים|התחל הזמנה|שלם בקופה|כולל GST|חיפוש בתפריט...|נוכחי|מתוזמן|הושלם|תצורה|דוא״ל עובד|הכול|פריטים|בית|הוסף|שמור|בצע הזמנה · שלם בקופה|אין פריטים|התשלום התקבל ✓',
  ru: 'Добро пожаловать|Начать заказ|Оплатить на кассе|Включая GST|Поиск по меню...|Текущие|Запланированные|Готовые|Конфигурация|Почта сотрудника|Все|позиций|Главная|Добавить|Сохранить|Заказать · Оплатить на кассе|Пока нет товаров|Платёж получен ✓',
  uk: 'Ласкаво просимо|Почати замовлення|Оплатити на касі|GST включено|Пошук у меню...|Поточні|Заплановані|Завершені|Конфігурація|Пошта працівника|Усі|позиції|Головна|Додати|Зберегти|Замовити · Оплатити на касі|Поки немає товарів|Оплату отримано ✓',
  th: 'ยินดีต้อนรับ|เริ่มสั่งอาหาร|ชำระที่แคชเชียร์|รวม GST|ค้นหาเมนู...|ปัจจุบัน|ตามกำหนด|เสร็จสิ้น|ตั้งค่า|อีเมลพนักงาน|ทั้งหมด|รายการ|หน้าหลัก|เพิ่ม|บันทึก|สั่งอาหาร · ชำระที่เคาน์เตอร์|ยังไม่มีสินค้า|ชำระเงินแล้ว ✓',
  id: 'Selamat datang|Mulai pesan|Bayar di kasir|Termasuk GST|Cari menu...|Saat ini|Terjadwal|Selesai|Konfigurasi|Email staf|Semua|item|Beranda|Tambah|Simpan|Pesan · Bayar di kasir|Belum ada item|Pembayaran diterima ✓',
  ms: 'Selamat datang|Mula memesan|Bayar di kaunter|Termasuk GST|Cari menu...|Semasa|Dijadualkan|Selesai|Konfigurasi|E-mel staf|Semua|item|Utama|Tambah|Simpan|Buat pesanan · Bayar di kaunter|Tiada item lagi|Bayaran diterima ✓',
  hi: 'स्वागत है|ऑर्डर शुरू करें|काउंटर पर भुगतान करें|GST शामिल|मेन्यू खोजें...|वर्तमान|निर्धारित|पूर्ण|कॉन्फ़िगरेशन|कर्मचारी ईमेल|सभी|आइटम|होम|जोड़ें|सहेजें|ऑर्डर दें · काउंटर पर भुगतान|अभी कोई आइटम नहीं|भुगतान प्राप्त ✓',
  fil: 'Maligayang pagdating|Simulan ang pag-order|Magbayad sa cashier|Kasama ang GST|Maghanap sa menu...|Kasalukuyan|Naka-iskedyul|Tapos na|Configuration|Email ng staff|Lahat|item|Home|Idagdag|I-save|Mag-order · Bayad sa cashier|Wala pang item|Natanggap ang bayad ✓',
  cs: 'Vítejte|Začít objednávku|Zaplatit u pokladny|GST v ceně|Hledat v menu...|Aktuální|Plánované|Dokončené|Konfigurace|E-mail personálu|Vše|položek|Domů|Přidat|Uložit|Objednat · Zaplatit u pokladny|Zatím žádné položky|Platba přijata ✓',
  el: 'Καλώς ήρθατε|Έναρξη παραγγελίας|Πληρωμή στο ταμείο|Συμπεριλαμβάνεται GST|Αναζήτηση μενού...|Τρέχοντα|Προγραμματισμένα|Ολοκληρωμένα|Διαμόρφωση|Email προσωπικού|Όλα|είδη|Αρχική|Προσθήκη|Αποθήκευση|Παραγγελία · Πληρωμή στο ταμείο|Δεν υπάρχουν είδη|Η πληρωμή ελήφθη ✓',
  ro: 'Bine ați venit|Începe comanda|Plătește la casă|GST inclus|Caută în meniu...|Curente|Programate|Finalizate|Configurare|E-mail personal|Toate|articole|Acasă|Adaugă|Salvează|Comandă · Plătește la casă|Niciun articol|Plată primită ✓',
};
export const marketExtra: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.fromEntries(
  Object.entries(DRAFT).map(([language, line]) => {
    const values = line.split('|');
    if (values.length !== KEYS.length) throw new Error(`marketExtra ${language}: ${values.length} != ${KEYS.length}`);
    return [language, Object.fromEntries(KEYS.map((key, index) => [key, values[index]]))];
  })
);
export const marketExtraKeys = KEYS;
