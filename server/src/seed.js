// Nạp dữ liệu mẫu để trang có nội dung ngay khi mới dựng.
//   npm run seed    thêm tin mẫu nếu cơ sở dữ liệu đang trống
//   npm run reset   xoá sạch rồi nạp lại
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { AD_DAYS, UPLOAD_DIR } from './config.js';
import { SUB_BY_ID } from './lib/taxonomy.js';
import { buildSearchText } from './lib/text.js';
import { gradientPng } from './lib/png.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ASK = null, FREE = 0;

const SEED = [
  { cat: 'nha-thue', title: 'Nhà 4 phòng ngủ ở Westminster, gần Phước Lộc Thọ, garage 2 xe',
    price: 3400, unit: '/tháng', city: 'Westminster, CA', area: 'Little Saigon', featured: true, photos: 4,
    seller: 'Chị Hường', phone: '(714) 555-0142', ago: 35 * MIN,
    descr: 'Nhà single story 1,650 sqft, 4 bed 2 bath, sân sau rộng, garage 2 xe.\nCách Phước Lộc Thọ 5 phút, gần chợ ABC và trường Johnson Middle School.\nMới sơn lại, sàn gỗ, central AC, có máy giặt máy sấy.\nCredit check, deposit 1 tháng, lease 1 năm. Không nuôi thú.' },

  { cat: 'phong-thue', title: 'Phòng cho thuê nữ ở Garden Grove, bao điện nước internet',
    price: 750, unit: '/tháng', city: 'Garden Grove, CA', area: 'gần Brookhurst và Westminster', featured: false, photos: 1,
    seller: 'Bạn Linh', phone: '(657) 555-0119', ago: 2 * HOUR,
    descr: 'Phòng riêng có cửa sổ, dùng chung bath với một người nữ.\nBao điện nước, internet, chỗ đậu xe ngoài driveway.\nGiờ tự do, nhà sạch, không khói thuốc, có chỗ nấu ăn.\nDeposit 400 đô. Dọn vào được từ đầu tháng sau.' },

  { cat: 'viec-nail', title: 'Cần thợ nail biết bột và chân tay nước, bao lương 1,000 một tuần',
    price: 1000, unit: '/tuần', city: 'Santa Ana, CA', area: 'khu Mỹ trắng', featured: true, photos: 0,
    seller: 'Tiệm Ngọc Anh', phone: '(714) 555-0167', ago: 4 * HOUR,
    descr: 'Tiệm khu Mỹ trắng, tip cao, cần 2 thợ làm full time hoặc cuối tuần.\nYêu cầu: biết bột, gel, dip, chân tay nước; có license California.\nBao lương trong 2 tháng đầu, sau đó ăn chia 6/4, tip riêng.\nTiệm đóng cửa Chủ Nhật. Gọi hoặc text trong giờ làm.' },

  { cat: 'oto', title: 'Toyota Camry LE 2019, 62,000 miles, một chủ, title clean',
    price: 18900, unit: '', city: 'San Jose, CA', area: 'East San Jose', featured: false, photos: 3,
    seller: 'Anh Dũng', phone: '(408) 555-0193', ago: 7 * HOUR,
    descr: 'Xe gia đình đi kỹ, bảo dưỡng đúng hãng, có đủ record service.\nTitle clean, không accident, smog check xong, registration còn dài.\nMáy số êm, lạnh tốt, lốp còn 70 phần trăm, có backup camera và CarPlay.\nTrả cash, thương lượng nhẹ. Xem xe cuối tuần.' },

  { cat: 'sua-nha', title: 'Nhận remodel nhà bếp, phòng tắm, có license và insurance',
    price: ASK, unit: '', city: 'Houston, TX', area: 'nhận vùng Houston và phụ cận', featured: false, photos: 0,
    seller: 'Bình Construction', phone: '(713) 555-0128', ago: 9 * HOUR,
    descr: 'Nhận remodel kitchen, bathroom, lát sàn, sơn trong ngoài, làm patio.\nCó license nhà nước Texas và liability insurance, xin permit đầy đủ.\nƯớc giá và tư vấn miễn phí tại nhà, có hợp đồng rõ ràng, bảo hành 2 năm.\nNói tiếng Việt và tiếng Anh, làm cả Thứ Bảy.' },

  { cat: 'apt-thue', title: 'Condo 2 bed 2 bath ở Irvine, trong gated community có hồ bơi',
    price: 2750, unit: '/tháng', city: 'Irvine, CA', area: 'Woodbridge', featured: true, photos: 3,
    seller: 'Chị Mai', phone: '(949) 555-0176', ago: 11 * HOUR,
    descr: 'Condo tầng 2, 1,080 sqft, 2 bed 2 bath, balcony, 2 chỗ đậu xe có mái.\nCommunity có hồ bơi, gym, sân tennis, bảo vệ ra vào.\nTrong khu học Irvine Unified, đi bộ ra công viên.\nRent gồm nước và rác. Deposit 1 tháng, lease 12 tháng.' },

  { cat: 'viec-nhahang', title: 'Nhà hàng cần người chạy bàn và phụ bếp, ca chiều tối',
    price: 18, unit: '/giờ', city: 'Garden Grove, CA', area: 'Bolsa Ave', featured: false, photos: 0,
    seller: 'Nhà hàng Cô Ba', phone: '(714) 555-0135', ago: 14 * HOUR,
    descr: 'Cần 2 người chạy bàn và 2 phụ bếp, ca 3 giờ chiều tới 9 giờ tối.\nCộng tip chia đều, bao một bữa ăn, trả lương mỗi 2 tuần.\nNhận cả sinh viên làm part time, không cần kinh nghiệm, có người chỉ việc.\nƯu tiên người ở gần và nói được tiếng Anh căn bản.' },

  { cat: 'dien-tu', title: 'Tủ lạnh mini và máy lạnh portable, dọn nhà bán gấp',
    price: 240, unit: '', city: 'Falls Church, VA', area: 'Seven Corners', featured: false, photos: 1,
    seller: 'Anh Khoa', phone: '(703) 555-0151', ago: 18 * HOUR,
    descr: 'Tủ lạnh mini 3.2 cu ft dùng một năm, còn lạnh tốt, sạch.\nMáy lạnh portable 8,000 BTU có remote, mua năm ngoái ở Home Depot.\nBán cả hai 240 đô, mua lẻ tủ lạnh 90 đô, máy lạnh 170 đô.\nDọn nhà cuối tháng nên bán gấp, người mua tự chở.' },

  { cat: 'don-nha', title: 'Xe truck dọn nhà, chở hàng, làm cả cuối tuần',
    price: ASK, unit: '', city: 'Los Angeles, CA', area: 'LA và Orange County', featured: false, photos: 0,
    seller: 'Anh Tân', phone: '(213) 555-0184', ago: 20 * HOUR,
    descr: 'Xe truck 16 ft và 20 ft, có 2 người bốc xếp, đủ dolly và moving blanket.\nNhận dọn nhà, dọn apartment, chở furniture mua ở store về.\nBáo giá theo chuyến hoặc theo giờ, nói trước giá, không phụ phí.\nLàm cả cuối tuần và ngày lễ. Có nhận đi tiểu bang gần.' },

  { cat: 'nha-ban', title: 'Nhà 3 bed 2 bath, 1,480 sqft ở Garden Grove, khu học tốt',
    price: 985000, unit: '', city: 'Garden Grove, CA', area: 'gần Chapman và Euclid', featured: false, photos: 3,
    seller: 'Chị Thu', phone: '(714) 555-0108', ago: 1 * DAY,
    descr: 'Nhà single story 1,480 sqft trên lot 6,200 sqft, 3 bed 2 bath, garage 2 xe.\nMái mới thay năm ngoái, central AC, dual pane window, sàn laminate.\nTrong khu Garden Grove Unified, gần chợ Việt và nhà thờ.\nChính chủ bán, agent có khách xin gọi trước.' },

  { cat: 'day-kem', title: 'Dạy kèm Toán và luyện thi SAT tại nhà, 12 năm kinh nghiệm',
    price: 60, unit: '/giờ', city: 'Westminster, CA', area: 'Little Saigon và vùng phụ cận', featured: false, photos: 0,
    seller: 'Cô Hạnh', phone: '(714) 555-0172', ago: 1 * DAY + 5 * HOUR,
    descr: 'Nhận dạy Algebra, Geometry, Pre-Calculus và luyện SAT Math.\n12 năm dạy ở trường public, biết rõ chương trình California.\nDạy một kèm một hoặc nhóm 2 đến 3 em tại nhà học sinh, có test đầu vào.\nNhóm thì 40 đô một giờ. Báo cáo tiến độ cho phụ huynh mỗi tháng.' },

  { cat: 'thue-vu', title: 'Khai thuế cá nhân và business, mở LLC, làm sổ sách',
    price: ASK, unit: '', city: 'Houston, TX', area: 'Bellaire', featured: false, photos: 1,
    seller: 'Trần và Associates', phone: '(832) 555-0147', ago: 1 * DAY + 9 * HOUR,
    descr: 'Khai thuế cá nhân từ 95 đô, thuế business từ 350 đô, có e-file ngay.\nNhận mở LLC, xin EIN, làm payroll và sales tax hàng tháng cho tiệm nail, nhà hàng.\nCó Enrolled Agent đại diện khi IRS gửi thư hoặc audit.\nNói tiếng Việt, mở cửa Thứ Bảy trong mùa thuế. Lấy hẹn trước.' },

  { cat: 'sang-nhuong', title: 'Sang tiệm nail 8 bàn 6 ghế ở Dallas, đang đông khách',
    price: 85000, unit: '', city: 'Dallas, TX', area: 'North Dallas', featured: true, photos: 4,
    seller: 'Anh Hoàng', phone: '(972) 555-0163', ago: 2 * DAY,
    descr: 'Tiệm 1,400 sqft trong shopping center có Kroger, parking rộng.\n8 bàn nail, 6 ghế pedicure, 2 phòng wax, income trung bình 28,000 đô một tháng.\nRent 3,200 đô một tháng, lease còn 4 năm, landlord dễ.\nSang gồm toàn bộ đồ đạc và khách quen. Lý do: về hưu.' },

  { cat: 'viec-may', title: 'Cần thợ may công nghiệp, trả theo sản phẩm, nhận người mới',
    price: ASK, unit: '', city: 'Los Angeles, CA', area: 'Downtown Garment District', featured: false, photos: 0,
    seller: 'Xưởng may Hùng Phát', phone: '(323) 555-0120', ago: 2 * DAY + 4 * HOUR,
    descr: 'Cần 10 thợ may single needle và overlock, 3 người cắt chỉ đóng gói.\nTrả theo sản phẩm, thợ quen làm được 900 tới 1,300 đô một tuần.\nXưởng có máy lạnh, chỗ đậu xe, trả lương mỗi tuần bằng check.\nNhận cả người chưa biết may, chỉ việc 2 tuần có trợ cấp.' },

  { cat: 'mien-phi', title: 'Cho miễn phí bàn học và kệ sách, tự đến lấy',
    price: FREE, unit: '', city: 'Seattle, WA', area: 'Beacon Hill', featured: false, photos: 1,
    seller: 'Chị Nga', phone: '(206) 555-0159', ago: 2 * DAY + 10 * HOUR,
    descr: 'Bàn học 48 inch và kệ sách 4 tầng bằng gỗ, còn chắc, chỉ xước nhẹ mặt bàn.\nCho miễn phí cho ai cần, ưu tiên gia đình có con đang đi học.\nĐồ để ở garage nên dễ lấy. Text trước rồi qua lấy buổi tối hoặc cuối tuần.' },

  { cat: 'com-thang', title: 'Nhận đặt cơm tháng, giao tận nơi vùng Little Saigon',
    price: 9, unit: '/suất', city: 'Westminster, CA', area: 'Westminster, Garden Grove, Santa Ana', featured: false, photos: 1,
    seller: 'Cơm nhà Dì Tư', phone: '(714) 555-0191', ago: 3 * DAY,
    descr: 'Mỗi suất gồm cơm, một món mặn, một món xào và canh; thực đơn đổi mỗi ngày.\nĐặt từ 10 suất giao miễn phí trong vòng 5 miles, giao trước 11 giờ 30 sáng.\nCó suất chay ngày rằm và mùng một. Nấu ít dầu, vừa miệng người lớn tuổi.\nĐặt theo tháng bớt 5 phần trăm, trả tiền cuối tuần bằng cash hoặc Zelle.' },

  { cat: 'suc-khoe', title: 'Đấm bóp trị liệu vai cổ, bấm huyệt, có nữ kỹ thuật viên',
    price: 70, unit: '/giờ', city: 'San Jose, CA', area: 'Story Rd', featured: false, photos: 0,
    seller: 'Cơ sở Y Tâm', phone: '(669) 555-0133', ago: 3 * DAY + 6 * HOUR,
    descr: 'Trị liệu đau mỏi vai cổ, lưng, mất ngủ do căng thẳng.\nKỹ thuật viên có chứng chỉ massage therapy của tiểu bang.\n60 phút 70 đô, 90 phút 95 đô. Mua 10 lần tặng một lần.\nMở 9 giờ sáng tới 8 giờ tối, kể cả cuối tuần. Lấy hẹn trước.' },

  { cat: 'noi-that', title: 'Bộ sofa sectional và bàn coffee, thanh lý dọn nhà',
    price: 320, unit: '', city: 'Philadelphia, PA', area: 'South Philly', featured: false, photos: 2,
    seller: 'Anh Việt', phone: '(215) 555-0146', ago: 4 * DAY,
    descr: 'Sofa sectional nỉ xám 8 ft nhân 5 ft, mua 2 năm ở Ashley, khung còn chắc.\nNỉ sạch, có bọc rời giặt máy được. Tặng kèm bàn coffee mặt kính.\nBán cả bộ, người mua tự chở. Nhà có driveway dễ đậu truck.\nXem hàng buổi tối hoặc cuối tuần.' },

  { cat: 'tim-nguoi', title: 'Tìm người cậu thất lạc sau 1975, quê Vĩnh Lợi, Bạc Liêu',
    price: FREE, unit: '', city: 'Toàn nước Mỹ', area: '', featured: false, photos: 0,
    seller: 'Gia đình bà Sáu', phone: '(714) 555-0177', ago: 5 * DAY,
    descr: 'Tìm ông Nguyễn Văn Tám, sinh khoảng 1955, quê Vĩnh Lợi, Bạc Liêu.\nSang Mỹ khoảng năm 1980, nghe nói từng ở vùng New Orleans làm nghề đánh cá.\nCó vết thương cũ ở chân phải. Gia đình tìm nhiều năm chưa gặp.\nAi biết tin xin gọi giúp, gia đình xin hậu tạ. Cảm ơn mọi người đã chia sẻ.' },

  { cat: 'lam-vuon', title: 'Nhận cắt cỏ, tỉa cây theo tháng cho nhà và apartment',
    price: ASK, unit: '', city: 'Atlanta, GA', area: 'Gwinnett, Duluth, Norcross', featured: false, photos: 1,
    seller: 'Anh Lợi', phone: '(678) 555-0115', ago: 5 * DAY + 8 * HOUR,
    descr: 'Cắt cỏ, edging, thổi lá, tỉa bush, cắt cành cây cao, dọn rác vườn chở đi.\nCó đủ máy và trailer, làm xong dọn sạch driveway mới về.\nHợp đồng theo tháng giá tốt hơn làm lẻ; nhận cả apartment và cơ sở thương mại.\nXem vườn rồi báo giá, không thu phí khảo sát.' },

  { cat: 'viec-vp', title: 'Cần nhân viên văn phòng nói được tiếng Việt và tiếng Anh',
    price: 22, unit: '/giờ', city: 'Falls Church, VA', area: 'Eden Center', featured: false, photos: 0,
    seller: 'Công ty Minh Khang', phone: '(571) 555-0102', ago: 6 * DAY,
    descr: 'Trả lời điện thoại, lấy hẹn cho khách, nhập dữ liệu, lưu hồ sơ.\nYêu cầu: nói và viết được tiếng Việt lẫn tiếng Anh, biết Excel và email.\nFull time, nghỉ Thứ Bảy Chủ Nhật, có paid holiday.\nGửi resume qua email hoặc gọi lấy hẹn phỏng vấn.' },

  { cat: 'du-lich', title: 'Vé máy bay về Việt Nam, tour Hawaii, cruise Mexico',
    price: ASK, unit: '', city: 'Westminster, CA', area: 'Bolsa Ave', featured: false, photos: 3,
    seller: 'Du lịch Sao Mai', phone: '(714) 555-0199', ago: 6 * DAY + 5 * HOUR,
    descr: 'Vé khứ hồi Mỹ về Việt Nam từ 980 đô tuỳ hãng và ngày đi, giữ chỗ không mất phí.\nTour Hawaii 6 ngày, cruise Mexico 7 ngày, tour Âu Châu khởi hành tháng 6.\nNhận làm visa, giấy miễn thị thực, gia hạn hộ chiếu.\nVăn phòng mở Thứ Hai tới Thứ Bảy. Có người đưa đón phi trường.' },

  { cat: 'ong-nuoc', title: 'Sửa điện, ống nước, water heater, có mặt trong ngày',
    price: ASK, unit: '', city: 'Houston, TX', area: 'Houston và vùng phụ cận', featured: false, photos: 0,
    seller: 'Anh Thắng', phone: '(281) 555-0124', ago: 7 * DAY,
    descr: 'Sửa rò nước, thay faucet, thông cống, gắn và sửa water heater, garbage disposal.\nSửa điện trong nhà: ổ cắm, breaker, đèn, quạt hút.\nCó mặt trong ngày nếu gọi trước 3 giờ chiều, làm cả cuối tuần.\nBáo giá trước khi làm. Sửa không được không lấy tiền công.' },

  { cat: 'giat-tham', title: 'Giặt thảm, sofa, ghế xe bằng máy hơi nóng',
    price: 120, unit: '', city: 'Dallas, TX', area: 'Garland, Richardson, Plano', featured: false, photos: 1,
    seller: 'Chị Dung', phone: '(469) 555-0137', ago: 8 * DAY,
    descr: 'Giặt thảm bằng máy hơi nóng, hút sạch nước, thảm khô trong 4 tới 6 giờ.\nNhà 3 phòng 120 đô, mỗi phòng thêm 30 đô. Sofa 3 chỗ 80 đô.\nNhận giặt thảm apartment trước khi move out, có receipt cho landlord.\nThuốc giặt an toàn cho trẻ nhỏ và thú nuôi.' },

  { cat: 'tu-vi', title: 'Coi tử vi, tướng số, chọn ngày tốt cưới hỏi và khai trương',
    price: 40, unit: '/lần', city: 'Garden Grove, CA', area: 'Westminster Ave', featured: false, photos: 0,
    seller: 'Thầy Minh', phone: '(714) 555-0154', ago: 9 * DAY,
    descr: 'Coi tử vi trọn đời, xem tướng, giải đáp chuyện gia đạo và công việc.\nChọn ngày tốt cưới hỏi, khai trương tiệm, động thổ, nhập trạch.\nXem cho cả gia đình 100 đô.\nXem tại nhà hoặc qua điện thoại. Lấy hẹn trước, xin đừng gọi sau 9 giờ tối.' },

  { cat: 'loi-nguyen', title: 'Lời nguyện tạ ơn Đức Mẹ Hằng Cứu Giúp',
    price: FREE, unit: '', city: 'Toàn nước Mỹ', area: '', featured: false, photos: 0,
    seller: 'Gia đình Maria Lan', phone: '(714) 555-0161', ago: 10 * DAY,
    descr: 'Gia đình chúng con xin tạ ơn Đức Mẹ Hằng Cứu Giúp đã cho con trai chúng con qua được cơn bệnh nặng.\nXin Mẹ tiếp tục gìn giữ gia đình chúng con và những ai đang đau yếu.\nChúng con xin hứa loan truyền ơn Mẹ như lời đã khấn.' },
];

/* ------------------------------------------------------------------ */

const reset = process.argv.includes('--reset');

if (reset) {
  await db.exec('DELETE FROM ads; DELETE FROM reports;');
  // Xoá luôn hình cũ, vì không còn tin nào trỏ tới chúng nữa
  let removed = 0;
  for (const name of fs.readdirSync(UPLOAD_DIR)) {
    if (/\.(jpg|jpeg|png|webp)$/i.test(name)) {
      fs.rmSync(path.join(UPLOAD_DIR, name), { force: true });
      removed++;
    }
  }
  console.log(`Da xoa sach du lieu cu va ${removed} hinh khong con dung toi.`);
}

const existing = Number((await db.prepare('SELECT COUNT(*) AS n FROM ads').get())?.n || 0);
if (existing > 0) {
  console.log(`Co san ${existing} tin trong co so du lieu. Dung "npm run reset" neu muon nap lai.`);
  process.exit(0);
}

const insert = db.prepare(
  `INSERT INTO ads (id, cat, title, price, unit, city, area, descr, seller, phone, email,
                    images, featured, status, search_text, manage_token, ip,
                    created_at, updated_at, expires_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
);

const now = Date.now();
let madeImages = 0;

for (const s of SEED) {
  const entry = SUB_BY_ID.get(s.cat);
  if (!entry) {
    console.warn(`Bo qua tin co muc khong hop le: ${s.cat}`);
    continue;
  }
  const { group } = entry;

  // Hình minh hoạ: PNG chuyển sắc theo màu của mục
  const images = [];
  for (let i = 0; i < (s.photos || 0); i++) {
    const name = crypto.randomBytes(12).toString('hex') + '.png';
    const png = gradientPng(800, 600, group.g1, group.g3, group.g2, images.length + s.title.length + i);
    fs.writeFileSync(path.join(UPLOAD_DIR, name), png);
    images.push(`/uploads/${name}`);
    madeImages++;
  }

  const createdAt = now - s.ago;
  insert.run(
    crypto.randomBytes(6).toString('hex'),
    s.cat, s.title, s.price, s.unit, s.city, s.area, s.descr, s.seller, s.phone, '',
    JSON.stringify(images), s.featured ? 1 : 0, 'live',
    buildSearchText({ ...s }, entry.sub.name),
    crypto.randomBytes(24).toString('hex'),
    'seed',
    createdAt, createdAt, createdAt + AD_DAYS * DAY,
  );
}

const total = Number((await db.prepare('SELECT COUNT(*) AS n FROM ads').get())?.n || 0);
console.log(`Da nap ${total} tin mau va ${madeImages} hinh minh hoa.`);
