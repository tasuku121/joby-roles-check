/* 役職の階段（JOBY HAIR 案・2026-12-07 確認）。1行＝[日本語, English, Tiếng Việt]。
 * 5段：トレーニー → ジュニアアシスタント → アシスタント → ジュニアスタイリスト → スタイリスト。店長の段は置かない。
 * 店販の歩合は段3アシスタントから（率は未定。金額・率はここに書かない）。
 * 店販の売上金額は、上がる条件に入れない。条件は「商品を説明し、提案できるか」。
 * スタッフの名前と給与は、このファイルにもリポジトリにも入れない。 */
(function (root) {
  'use strict';

  const LEVELS = [
    {
      level: 1, name: ['トレーニー', 'Trainee', 'Học việc'],
      guide: ['経験不問', 'No experience needed', 'Không cần kinh nghiệm'],
      note: ['試用期間の人もここから始める', 'People on trial also start here', 'Người đang thử việc cũng bắt đầu ở đây'],
      commission: false,
      duties: [
        ['道具と薬の準備', 'Prepare tools and products', 'Chuẩn bị dụng cụ và thuốc'],
        ['器具の消毒', 'Disinfect tools', 'Khử trùng dụng cụ'],
        ['クロスとタオルの着け方', 'Put the cape and towel on guests', 'Choàng áo và khăn cho khách']
      ]
    },
    {
      level: 2, name: ['ジュニアアシスタント', 'Junior Assistant', 'Phụ tóc Junior'],
      guide: ['経験6か月以上', '6+ months of experience', 'Kinh nghiệm từ 6 tháng'],
      commission: false,
      duties: [
        ['シャンプー（ヘッドスパ）', 'Shampoo (head spa)', 'Gội đầu (head spa)'],
        ['薬の流し', 'Rinse out chemicals', 'Xả thuốc'],
        ['ドライとブロー', 'Dry and blow-dry', 'Sấy khô và sấy tạo kiểu']
      ]
    },
    {
      level: 3, name: ['アシスタント', 'Assistant', 'Phụ tóc'],
      guide: ['経験1年以上', '1+ year of experience', 'Kinh nghiệm từ 1 năm'],
      commission: true,
      duties: [
        ['段1・2の仕事を1人で行う', 'Do all level 1 and 2 work alone', 'Tự làm toàn bộ việc của bậc 1 và 2'],
        ['施術前の髪と頭皮の確認', 'Check hair and scalp before service', 'Kiểm tra tóc và da đầu trước khi làm'],
        ['トリートメント', 'Treatment', 'Phục hồi tóc (treatment)'],
        ['薬の計量と調合', 'Measure and mix chemicals', 'Cân và pha thuốc'],
        ['家での手入れに合う店販商品を説明して勧める', 'Explain and recommend retail products for home care', 'Giới thiệu và tư vấn sản phẩm phù hợp để chăm sóc tóc tại nhà']
      ]
    },
    {
      level: 4, name: ['ジュニアスタイリスト', 'Junior Stylist', 'Stylist Junior'],
      guide: ['経験2年以上', '2+ years of experience', 'Kinh nghiệm từ 2 năm'],
      commission: true,
      duties: [
        ['カラー塗布', 'Apply hair color', 'Bôi thuốc nhuộm'],
        ['パーマの巻き', 'Wind perm rods', 'Cuốn lô uốn'],
        ['アイロン', 'Iron styling', 'Tạo kiểu bằng máy kẹp'],
        ['施術の後、家での手入れと商品をセットで提案する', 'After service, suggest home care with matching products', 'Sau khi làm, tư vấn cách chăm sóc tại nhà kèm sản phẩm phù hợp'],
        ['後輩の練習を見る', 'Watch over juniors’ practice', 'Kèm các bạn mới tập luyện']
      ]
    },
    {
      level: 5, name: ['スタイリスト', 'Stylist', 'Stylist'],
      guide: ['経験3年以上', '3+ years of experience', 'Kinh nghiệm từ 3 năm'],
      commission: true,
      duties: [
        ['相談から仕上げまで1人で担当する', 'Handle each guest alone, from consultation to finish', 'Tự phụ trách khách từ tư vấn đến hoàn thiện'],
        ['後輩の指導', 'Train juniors', 'Hướng dẫn các bạn mới'],
        ['指名と再来店を増やす', 'Grow requests and repeat visits', 'Tăng khách chỉ định và khách quay lại'],
        ['お客様ごとに続けて使う商品を提案し、次の来店につなげる', 'Suggest products each guest can keep using, and link it to the next visit', 'Tư vấn sản phẩm dùng lâu dài cho từng khách, gắn với lần hẹn sau']
      ]
    }
  ];

  // 上がる条件（from の段 → from+1 の段）。items は、ケンさんが技術のチェック表で合格をつける項目
  const TEST_KEN = ['ケンさんに施術して見せる', 'Perform on Ken', 'Làm trực tiếp trên anh Ken'];
  const TEST_MODEL = ['モデル［　］人で試験', 'Test on [ ] models', 'Thi trên [ ] người mẫu'];
  const STEPS = [
    { from: 1, months: 6, test: TEST_KEN, items: [
      { id: 's1-shampoo', t: ['シャンプー（ヘッドスパ）', 'Shampoo (head spa)', 'Gội đầu (head spa)'] },
      { id: 's1-rinse', t: ['薬の流し', 'Rinse out chemicals', 'Xả thuốc'] },
      { id: 's1-blow', t: ['ドライとブロー', 'Dry and blow-dry', 'Sấy khô và sấy tạo kiểu'] }
    ] },
    { from: 2, months: 6, test: TEST_KEN, items: [
      { id: 's2-check', t: ['髪と頭皮の確認', 'Check hair and scalp', 'Kiểm tra tóc và da đầu'] },
      { id: 's2-treatment', t: ['トリートメント', 'Treatment', 'Phục hồi tóc (treatment)'] },
      { id: 's2-mix', t: ['薬の計量と調合', 'Measure and mix chemicals', 'Cân và pha thuốc'] },
      { id: 's2-product', t: ['商品の名前と使い方を説明できる（ケンさんがお客様役）', 'Explain product names and how to use them (Ken plays the guest)', 'Giải thích tên và cách dùng sản phẩm (anh Ken đóng vai khách)'] }
    ] },
    { from: 3, months: 12, test: TEST_MODEL, items: [
      { id: 's3-color', t: ['カラー塗布', 'Apply hair color', 'Bôi thuốc nhuộm'] },
      { id: 's3-perm', t: ['パーマの巻き', 'Wind perm rods', 'Cuốn lô uốn'] },
      { id: 's3-iron', t: ['アイロン', 'Iron styling', 'Tạo kiểu bằng máy kẹp'] },
      { id: 's3-homecare', t: ['家での手入れの説明', 'Explain home care', 'Hướng dẫn chăm sóc tóc tại nhà'] },
      { id: 's3-propose', t: ['髪に合わせて商品を1つ選んで勧める', 'Choose and recommend one product that suits the guest’s hair', 'Chọn và tư vấn một sản phẩm hợp với tóc khách'] }
    ] },
    { from: 4, months: 12, test: TEST_MODEL, items: [
      { id: 's4-counsel', t: ['カウンセリング', 'Consultation', 'Tư vấn'] },
      { id: 's4-cut', t: ['カット', 'Cut', 'Cắt'] },
      { id: 's4-colordesign', t: ['カラー設計', 'Color planning', 'Thiết kế màu'] },
      { id: 's4-bleach', t: ['ブリーチ', 'Bleach', 'Tẩy tóc'] },
      { id: 's4-perm', t: ['パーマ', 'Perm', 'Uốn'] },
      { id: 's4-straight', t: ['縮毛矯正', 'Straightening', 'Duỗi tóc'] },
      { id: 's4-complaint', t: ['苦情の対応', 'Handle complaints', 'Xử lý khiếu nại'] }
    ] }
  ];

  // どの段でも共通の条件（全部満たしたら、最後にケンさんが決める）
  const COMMON = [
    ['技術のチェック表で、次の段の項目に全部ケンさんの合格がついている', 'Ken has marked every skill for the next level as passed', 'Anh Ken đã đánh dấu đạt cho mọi kỹ năng của bậc tiếp theo'],
    ['在籍の期間が目安以上。試験に合格してケンさんが認めれば、期間の前でも上がれる', 'Time in level meets the guide. If you pass the test and Ken agrees, you can move up earlier', 'Thời gian ở bậc đạt mức tham khảo. Nếu đậu bài thi và anh Ken đồng ý, có thể lên sớm hơn'],
    ['半期評価：ケンさんの点の平均が3.5以上で、全項目が3以上（全員の基本を含む）', 'Half-year review: Ken’s average is 3.5 or more, and every item is 3 or more (including the basics for everyone)', 'Đánh giá nửa năm: điểm trung bình của anh Ken từ 3,5 trở lên, mọi mục từ 3 trở lên (kể cả phần cơ bản cho mọi người)'],
    ['試験に合格する', 'Pass the test', 'Đậu bài thi'],
    ['最後にケンさんが決める', 'Ken makes the final decision', 'Anh Ken quyết định cuối cùng']
  ];
  const NO_SALES_TARGET = ['店販の売上の金額は、上がる条件に入れません。見るのは「商品を説明し、提案できるか」です。', 'Retail sales amounts are not a condition for moving up. What counts is whether you can explain and suggest products.', 'Doanh số bán sản phẩm không phải là điều kiện lên bậc. Điều được xem là bạn có giải thích và tư vấn sản phẩm được hay không.'];
  const COMMISSION = ['店販の歩合あり（率は未定）', 'Commission on retail sales (rate to be decided)', 'Có hoa hồng bán sản phẩm (tỷ lệ chưa quyết định)'];

  const TOP = LEVELS.length;
  // 項目の版。STEPS の項目を足す・消す・並べ替えたら、1つ上げる（前に出した本人コードを「古い」と見分けるため。tests が見張る）
  const VERSION = 1;
  const level = n => LEVELS.find(l => l.level === n) || null;
  const stepFrom = n => STEPS.find(s => s.from === n) || null;
  const allItems = () => STEPS.flatMap(s => s.items.map(it => Object.assign({ from: s.from }, it)));

  const api = { LEVELS, STEPS, COMMON, NO_SALES_TARGET, COMMISSION, TOP, VERSION, level, stepFrom, allItems };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.HR = root.HR || {}).ladder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
