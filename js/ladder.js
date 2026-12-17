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

  // 半期の評価シート（スプレッドシート「個人評価」案12 と同じ3項目）。点は1〜5、3が標準。見る機会が無かった項目は空のまま
  // point＝見るポイント（行ごと）。extra＝その等級から足して見ること
  const REVIEW_ITEMS = [
    { id: 'tech', name: ['技術面', 'Technical skills', 'Kỹ thuật'],
      point: [
        ['任された施術や準備を、「技術の基準」どおりに仕上げたか', 'Did they finish the services and preparation they were given to the skill standard?', 'Hoàn thành dịch vụ, khâu chuẩn bị đúng "tiêu chuẩn kỹ thuật"'],
        ['「安全のために必ずすること」と消毒を守ったか', 'Did they follow the safety musts and disinfection?', 'Làm đúng phần "bắt buộc để an toàn" và khử trùng'],
        ['異常があれば、止めて確認したか', 'Did they stop and check when something was wrong?', 'Dừng lại kiểm tra khi thấy bất thường'],
        ['安全を守らなかったときは、2点まで（案）', 'If they did not follow safety rules: 2 points at most (proposal)', 'Không tuân thủ an toàn: tối đa 2 điểm (đề xuất)']
      ] },
    { id: 'service', name: ['サービス', 'Guest service', 'Dịch vụ khách hàng'],
      point: [
        ['お客様に声をかけ、希望や困りごとを聞き取れたか', 'Did they talk to guests and listen to their wishes and worries?', 'Chủ động hỏi, lắng nghe mong muốn, khó khăn của khách']
      ],
      extra: [{ from: 3, t: ['等級3以上は、商品を説明し、提案できたかも見る', 'From level 3: also check whether they could explain and suggest products', 'Từ bậc 3: xem thêm có giới thiệu, tư vấn sản phẩm được không'] }] },
    { id: 'attitude', name: ['勤務姿勢', 'Work attitude', 'Thái độ làm việc'],
      point: [
        ['次の担当者が動けるよう、準備・引き継ぎ・記録をしたか', 'Did they prepare, hand over and record so the next person could work?', 'Chuẩn bị, bàn giao, ghi chép để người tiếp theo làm được'],
        ['予定に合わせて進め、遅れそうな時は早めに伝えたか', 'Did they keep to the plan and say early when running late?', 'Làm đúng tiến độ, báo sớm khi có thể chậm'],
        ['「全員の基本」10項目を守ったか', 'Did they follow the 10 basics for everyone?', 'Thực hiện 10 mục "quy định chung"']
      ],
      extra: [
        { from: 3, t: ['等級3以上は、後輩の手本になったか', 'From level 3: were they a good example for juniors?', 'Từ bậc 3: làm gương cho người mới'] },
        { from: 4, t: ['等級4・5は、後輩の練習を見て、直す点を記録したか', 'Levels 4 and 5: did they watch juniors practise and record what to fix?', 'Bậc 4, 5: xem phụ tóc luyện tập và ghi điểm cần sửa'] }
      ] }
  ];
  const REVIEW_SCALE = [
    { n: 5, t: ['店のお手本。後輩に教え、良いやり方を店に広げている。めったに付かない。付けるときは根拠を書く', 'A model for the salon: teaches juniors and spreads good ways of working. Rare; write the reason when you give it', 'Là tấm gương của tiệm: hướng dẫn đàn em, lan tỏa cách làm tốt. Điểm rất hiếm, khi chấm phải ghi rõ căn cứ'] },
    { n: 4, t: ['標準を続けたうえで、頼まれる前に動ける。技術面は「練習中の技術」も、見守りがあればできる', 'Keeps the standard and acts before being asked. For technical skills: can do skills still in practice when someone watches', 'Vượt chuẩn: chủ động làm trước khi được nhắc. Với mục kỹ thuật: làm được kỹ thuật đang học khi có người theo dõi'] },
    { n: 3, t: ['今の等級の基準どおりに、1人で安定してできる（標準）', 'Does it alone, steadily, to the standard of their current level (standard)', 'Tự làm ổn định, đúng tiêu chuẩn của bậc hiện tại (đạt chuẩn)'] },
    { n: 2, t: ['ときどき手助けが必要。または、直しが時々ある', 'Sometimes needs help, or sometimes has to redo work', 'Đôi khi cần hỗ trợ, hoặc thỉnh thoảng phải sửa lại'] },
    { n: 1, t: ['手助けがないと、基準どおりにできないことが多い', 'Often cannot meet the standard without help', 'Thường cần người hỗ trợ mới làm đúng tiêu chuẩn'] }
  ];
  const REVIEW_BASICS = ['「全員の基本」（10項目）は「勤務姿勢」で見る', 'The 10 basics for everyone are checked under "Work attitude"', '"Quy định chung" (10 mục) được chấm ở mục "Thái độ làm việc"'];
  // 平均を出すのに要る項目の数・受験の条件・昇給の段階（給与表のルール。金額はここに書かない）
  const REVIEW_RULE = { minItems: 3, examAvg: 3.5, examEach: 3, raise: [{ avg: 4.0, steps: 2 }, { avg: 3.0, steps: 1 }] };
  // 給与表の段階（号俸）は、どの等級も1〜5。段階5より上は基本給を上げず、賞与で報いる。上がる（昇格）と段階1から
  const PAY_STEPS = 5;

  // 技術の基準（スプレッドシート「等級基準書」の「技術の基準」案11）。チェック表の項目ごとに
  // std＝「できる」と判断する基準、safe＝安全のために必ずすること。日本語とベトナム語はシートのとおり
  const C = (std, safe) => ({ std, safe });
  const CRITERIA = {
    's1-shampoo': [C(['湯温と力加減を確かめ、店の手順と時間で頭皮を洗い、マッサージする', 'Check water temperature and pressure with the guest. Wash and massage the scalp following the salon’s steps and time.', 'Hỏi khách về nhiệt độ nước và lực tay. Gội và massage da đầu đúng quy trình, thời gian của tiệm.'],
      ['顔や服をぬらさず、首の痛みを確認する。頭皮に傷や炎症があれば施術前に相談する', 'Keep the guest’s face and clothes dry, and check for neck pain. If the scalp has a wound or inflammation, ask before starting.', 'Giữ mặt và áo khách khô, hỏi xem khách có đau cổ. Nếu da đầu bị thương hoặc viêm, hỏi người phụ trách trước khi làm.'])],
    's1-rinse': [C(['カラーやパーマの薬を、洗い残さず流す', 'Rinse out color and perm chemicals completely.', 'Xả sạch thuốc nhuộm, uốn'],
      ['目や耳に入れない。しみないか確かめる', 'Keep chemicals out of the eyes and ears. Ask if it stings.', 'Không để vào mắt, tai; hỏi khách có rát không'])],
    's1-blow': [C(['根元まで乾かし、毛流れを整える', 'Dry down to the roots and set the hair flow.', 'Sấy khô chân tóc, vào nếp'],
      ['熱風を同じ所に当て続けない', 'Don’t keep hot air on one spot.', 'Không thổi nóng lâu một chỗ'])],
    's2-check': [C(['トリートメントの前に髪と頭皮の状態を確認し、気になる点を担当者に伝える', 'Check the hair and scalp before treatment, and tell the person in charge about anything of concern.', 'Kiểm tra tóc và da đầu trước khi phục hồi, báo cho người phụ trách nếu thấy bất thường.'],
      ['頭皮に傷や炎症があれば、始めずに相談する', 'If the scalp has a wound or inflammation, don’t start. Ask first.', 'Da đầu có vết thương, viêm: không làm, hỏi trước'])],
    's2-treatment': [C(['薬の量・順番・置く時間を守り、手ざわりを確かめる', 'Follow the amount, order and time for each product, and check how the hair feels.', 'Đúng lượng, thứ tự, thời gian; kiểm tra độ mềm'],
      ['髪の状態に迷ったら、施術の前に相談する', 'If you are unsure about the hair’s condition, ask before starting.', 'Không chắc tình trạng tóc: hỏi trước khi làm'])],
    's2-mix': [C(['指示された薬・量・割合を、声に出して確かめて作る', 'Say the instructed product, amount and ratio out loud to confirm, then mix.', 'Đọc lại loại, lượng, tỷ lệ rồi pha'],
      ['手袋と換気。目印のない薬、残った薬を使わない', 'Wear gloves and ventilate. Never use unlabeled or leftover chemicals.', 'Đeo găng, thông gió; không dùng thuốc không nhãn, thuốc thừa'])],
    's2-product': [C(['店の商品の名前・使い方・合う髪を、見ないで説明できる', 'Explain each salon product’s name, how to use it and which hair it suits, without looking.', 'Nói được tên, cách dùng, loại tóc phù hợp của sản phẩm mà không cần xem'],
      ['効果を大げさに言わない', 'Don’t exaggerate what a product does.', 'Không nói quá công dụng của sản phẩm'])],
    's3-color': [C(['根元と全体を、ムラなく［　］分以内に塗る', 'Apply to the roots and all over, evenly, within [ ] minutes.', 'Bôi chân và toàn bộ tóc đều màu trong [   ] phút'],
      ['しみる・赤いときは、すぐ止めて報告する', 'If it stings or the skin turns red, stop at once and report.', 'Khách rát, đỏ da: dừng ngay và báo'])],
    's3-perm': [C(['指示どおりの位置と強さで、［　］分以内に巻く', 'Wind at the instructed position and tension within [ ] minutes.', 'Cuốn đúng vị trí, đúng lực trong [   ] phút'],
      ['髪を引っぱりすぎない。薬を肌に付けない', 'Don’t pull the hair too hard. Keep chemicals off the skin.', 'Không kéo căng quá; không để thuốc dính da'])],
    's3-iron': [C(['決めた温度で、折れや跡を付けずに仕上げる', 'Finish at the set temperature without kinks or marks.', 'Đúng nhiệt độ, không gãy nếp, không để vết'],
      ['温度を確かめ、肌から離して使う', 'Check the temperature and keep the iron away from the skin.', 'Kiểm tra nhiệt độ, giữ khoảng cách với da'])],
    's3-homecare': [C(['髪の状態に合う手入れを、理由と一緒に説明する', 'Explain home care that suits the hair, with the reasons.', 'Giải thích cách chăm sóc phù hợp với tóc và lý do'],
      ['肌に異常のある人には、商品をすすめない', 'Don’t recommend products to guests with skin problems.', 'Da có bất thường: không giới thiệu sản phẩm'])],
    's3-propose': [C(['髪と家での手入れに合わせて商品を1つ選び、理由と一緒に勧める', 'Choose one product that fits the hair and home care, and recommend it with the reasons.', 'Chọn 1 sản phẩm hợp với tóc và cách chăm sóc tại nhà, giới thiệu kèm lý do'],
      ['肌に異常のある人には、すすめない。断られたら、重ねて勧めない', 'Don’t recommend to guests with skin problems. If the guest says no, don’t push again.', 'Da có bất thường: không giới thiệu. Khách từ chối: không mời lại'])],
    's4-counsel': [C(['希望・過去の施術・予算を聞き、仕上がり・時間・料金に合意をもらう', 'Ask about wishes, past services and budget. Agree with the guest on the result, time and price.', 'Hỏi mong muốn, lịch sử làm tóc, ngân sách; thống nhất kết quả, thời gian, giá'],
      ['難しい希望は、理由を説明して別の案を出す', 'If a wish is hard to do, explain why and offer another option.', 'Nếu khó thực hiện: giải thích lý do, đề xuất cách khác']),
      C(['太さ・くせ・傷み・履歴を見て、薬を選んだ理由を言える', 'Look at thickness, curl, damage and history, and explain why you chose the products.', 'Xem độ dày, độ xoăn, hư tổn, lịch sử; giải thích được lý do chọn thuốc'],
        ['頭皮の傷や赤み、かぶれた経験を確かめる', 'Check for scalp wounds, redness and past allergic reactions.', 'Kiểm tra vết thương, vùng đỏ, tiền sử dị ứng'])],
    's4-cut': [C(['ワンレングス・グラデーション・レイヤー・前髪を、左右そろえて切れる', 'Cut one-length, graduation, layers and bangs, even on both sides.', 'Cắt one-length, gradation, layer, mái cân đối hai bên'],
      ['刃で肌を傷つけない。器具を毎回消毒する', 'Don’t cut the skin. Disinfect tools after every guest.', 'Không làm xước da; khử trùng dụng cụ sau mỗi khách'])]
  };
  const COLOR = [C(['配合と置く時間を決め、ハイライト・バレイヤージュ・インナーカラーまで仕上げる', 'Decide the formula and processing time, and finish highlights, balayage and hidden color.', 'Quyết định công thức, thời gian ủ; làm được highlight, balayage, hidden light'],
    ['染毛でかぶれた人には、同じ種類の染毛剤を使わない', 'For guests who reacted to a hair dye before, never use the same type of dye.', 'Khách từng dị ứng: không dùng thuốc nhuộm cùng loại'])];
  const PERM = [C(['髪に合う薬とロッドを選び、コールドとホットを使い分け、かかり具合で止められる', 'Choose products and rods that suit the hair, use cold and hot perms correctly, and stop at the right point.', 'Chọn thuốc, lô; phân biệt uốn lạnh, uốn nóng; kiểm tra và dừng đúng lúc'],
    ['傷みが強いときは毛束で試し、無理なら断る', 'If the hair is badly damaged, test on a strand. If it won’t work, decline.', 'Tóc hư nặng: thử trên lọn tóc, không phù hợp thì từ chối'])];
  CRITERIA['s4-colordesign'] = COLOR; CRITERIA['s4-bleach'] = COLOR;
  CRITERIA['s4-perm'] = PERM; CRITERIA['s4-straight'] = PERM;
  CRITERIA['s4-complaint'] = [C(['話を最後まで聞き、直し方と日時を決め、記録する', 'Listen to the end, agree on how and when to fix it, and record it.', 'Nghe hết, thống nhất cách sửa và lịch hẹn, ghi lại'],
    ['けがや肌の異常は、すぐケンさんに知らせる', 'Report any injury or skin problem to Ken at once.', 'Bị thương, da bất thường: báo anh Ken ngay'])];

  // 段1の仕事の基準（チェック表の項目は無いので、階段の画面で開く）
  CRITERIA['l1-prep'] = [C(['メニュー別の道具をそろえ、使った器具を毎回消毒する', 'Set out the right tools for each menu, and disinfect used tools every time.', 'Chuẩn bị đúng dụng cụ; khử trùng sau mỗi lần dùng'],
    ['薬を使うときは手袋と換気。保管場所を守る', 'Wear gloves and air the room when using chemicals. Store them in the right place.', 'Dùng thuốc: đeo găng, thông gió; cất đúng chỗ'])];
  CRITERIA['l1-cape'] = [C(['服をぬらさず、首が苦しくないように着ける', 'Put them on without wetting clothes or squeezing the neck.', 'Không ướt áo, không siết cổ khách'],
    ['首の肌に直接ふれる物は、お客様ごとに替える', 'Change anything that touches the neck for every guest.', 'Thay đồ chạm cổ sau mỗi khách'])];
  LEVELS[0].crit = [['l1-prep', ['準備と消毒', 'Preparation and disinfection', 'Chuẩn bị, khử trùng']], ['l1-cape', ['クロスとタオル', 'Cape and towel', 'Áo choàng, khăn']]];

  // 責任（等級基準書の「責任」の欄。日本語とベトナム語はシートのとおり）
  const RESP = {
    1: [['器具と席の衛生', 'Clean tools and stations', 'Vệ sinh dụng cụ và chỗ ngồi'], ['指示を確かめて動く', 'Check instructions before acting', 'Xác nhận chỉ dẫn trước khi làm']],
    2: [['お客様の快適さと安全', 'Guest comfort and safety', 'Sự thoải mái, an toàn của khách'], ['薬の洗い残しを出さない', 'Leave no chemicals in the hair', 'Xả sạch thuốc trên tóc']],
    3: [['担当メニューの質と時間', 'Quality and time of your services', 'Chất lượng, thời gian dịch vụ'], ['頭皮と髪の異常の報告', 'Report problems with scalp and hair', 'Báo bất thường ở tóc và da đầu'], ['新人への手本', 'Be an example for new staff', 'Làm mẫu cho người mới']],
    4: [['任された工程の質と時間', 'Quality and time of the steps you are given', 'Chất lượng, thời gian từng bước'], ['異常に気づき、止めて報告', 'Notice problems, stop and report', 'Dừng và báo khi có bất thường'], ['後輩の技術の上達', 'Juniors’ skill growth', 'Tiến bộ tay nghề của phụ tóc']],
    5: [['仕上がりと施術の安全', 'Results and safe service', 'Chất lượng và an toàn dịch vụ'], ['やり直しと苦情への対応', 'Redos and complaints', 'Sửa tóc, xử lý khiếu nại'], ['後輩の技術の上達', 'Juniors’ skill growth', 'Tiến bộ tay nghề của phụ tóc'], ['指名・再来店', 'Requests and repeat visits', 'Khách chọn đích danh và quay lại'], ['担当の売上', 'Your own sales', 'Doanh thu cá nhân']]
  };
  for (const l of LEVELS) l.resp = RESP[l.level];

  // 全員の基本（等級に関係なく、全員がする）。[名前, 決まり]
  const BASICS = [
    [['時間と身だしなみ', 'Time and appearance', 'Giờ giấc, tác phong'], ['始業時に準備を終え、清潔な服装でいる', 'Be ready when your shift starts, in clean clothes', 'Sẵn sàng khi vào ca, trang phục sạch sẽ']],
    [['あいさつと案内', 'Greeting and guiding', 'Chào hỏi, đón khách'], ['目を見てあいさつし、席まで案内する', 'Greet guests with eye contact and take them to their seat', 'Nhìn khách chào, đưa đến chỗ ngồi']],
    [['掃除と整理', 'Cleaning and tidying', 'Dọn dẹp, sắp xếp'], ['当番表どおり、全員でする', 'Everyone does it, following the duty roster', 'Theo lịch trực, cả tiệm cùng làm']],
    [['予約とメッセージ', 'Bookings and messages', 'Đặt lịch, tin nhắn'], ['その日のうちに返信する', 'Reply the same day', 'Trả lời trong ngày']],
    [['Salon Heroの記録', 'Salon Hero records', 'Ghi Salon Hero'], ['施術したメニューを毎回記録する', 'Record every service you do', 'Ghi dịch vụ sau mỗi khách']],
    [['在庫の確認', 'Stock check', 'Kiểm tra tồn kho'], ['決めた曜日に確認し、不足を知らせる', 'Check on the set day and report what is short', 'Kiểm tra đúng ngày, báo hàng thiếu']],
    [['助け合いと相談', 'Helping and talking', 'Giúp đỡ, trao đổi'], ['自分から手伝い、困ったらその日に話す', 'Help without being asked; if you have a problem, say so that day', 'Chủ động giúp; khó khăn nói ngay trong ngày']],
    [['お客様の情報', 'Guest information', 'Thông tin khách'], ['外で話さず、写真は許可を得て使う', 'Don’t talk about it outside; use photos only with permission', 'Không nói ra ngoài; dùng ảnh khi khách đồng ý']],
    [['手の衛生と体調', 'Hand hygiene and health', 'Vệ sinh tay, sức khỏe'], ['施術の前後に手を洗い、体調が悪ければ知らせる', 'Wash hands before and after service; say if you feel unwell', 'Rửa tay trước và sau khi làm; mệt thì báo']],
    [['事故やけが', 'Accidents and injuries', 'Sự cố, tai nạn'], ['すぐ止めて、その場でケンさんに知らせる', 'Stop at once and tell Ken on the spot', 'Dừng ngay và báo anh Ken tại chỗ']]
  ];

  // 運用のルール（等級基準書。［　］はケンさんが決めるまで空けておく）
  const RULES = [
    [['下の等級の技術', 'Skills of lower levels', 'Kỹ thuật bậc dưới'], ['等級2以上は、下の等級の技術もすべてできることが前提', 'From level 2, you must be able to do every skill of the levels below', 'Từ bậc 2: phải làm được mọi kỹ thuật của bậc dưới']],
    [['練習中の技術', 'Skills in practice', 'Kỹ thuật đang học'], ['お客様に行うのは、ケンさんか、その技術ができる人が見ているときだけ', 'Do them on guests only while Ken or someone who can do that skill is watching', 'Chỉ làm cho khách khi có anh Ken hoặc người làm được kỹ thuật đó theo dõi']],
    [['試験', 'Test', 'Kiểm tra'], ['「技術の基準」を使い、ケンさんが判定する。不合格なら［　］か月後に受け直せる', 'Ken judges using the skill standards. If you don’t pass, you can retake it after [ ] months', 'Anh Ken đánh giá theo tiêu chuẩn kỹ thuật. Nếu chưa đạt: kiểm tra lại sau [   ] tháng']],
    [['受験の条件', 'Who can take the test', 'Điều kiện dự thi'], ['個人評価で、ケンさんの平均が3.5以上、全項目が3点以上なら、昇格試験を受けられる', 'You can take the test when Ken’s average in the review is 3.5 or more and every item is 3 or more', 'Được dự thi nâng bậc khi anh Ken chấm trung bình từ 3,5 và mọi mục từ 3 điểm']],
    [['等級の見直し', 'Level review', 'Xét bậc'], ['半年に1回、ケンさんが個別面談で等級を見直す（案）', 'Proposal: twice a year, Ken reviews each person’s level in a one-to-one talk', 'Đề xuất: 6 tháng một lần, anh Ken gặp từng người để xem xét bậc.']],
    [['評価するもの', 'What is reviewed', 'Nội dung đánh giá'], ['個人評価シートの3項目（技術面、サービス、勤務姿勢）で評価する。店販の売上の金額は、評価にも昇格の条件にも入れない。売上は歩合で反映する（店販は等級3から。担当の売上は等級5）', 'The 3 items of the review sheet (technical skills, guest service, work attitude). Retail sales amounts are not part of the review or of moving up. Sales count toward commission (retail from level 3; your own sales at level 5)', 'Đánh giá theo 3 mục của phiếu đánh giá cá nhân (kỹ thuật, dịch vụ khách hàng, thái độ làm việc). Doanh số bán lẻ không tính vào đánh giá và điều kiện nâng bậc. Doanh thu tính vào hoa hồng (bán lẻ từ bậc 3; doanh thu cá nhân ở bậc 5)']],
    [['中途採用', 'Experienced hires', 'Người có kinh nghiệm'], ['経験年数を参考に、試用期間中の技術の確認で等級を決める', 'The level is set by checking skills during the trial, using years of experience as a guide', 'Xếp bậc theo kiểm tra tay nghề khi thử việc, tham khảo số năm kinh nghiệm']],
    [['早期昇格', 'Moving up early', 'Nâng bậc sớm'], ['試験に合格し、ケンさんが認めれば、期間の前でも昇格できる。年数だけでは昇格しない', 'Pass the test and get Ken’s OK, and you can move up before the time. Years alone never move you up', 'Đạt kiểm tra và được anh Ken đồng ý thì nâng sớm. Không nâng bậc chỉ vì số năm']],
    [['ケンさん', 'Ken', 'Anh Ken'], ['オーナーのため、この等級には入らない', 'As the owner, Ken is not part of these levels', 'Là chủ tiệm, không thuộc bảng cấp bậc này']]
  ];

  // 評価シートの「別の記録」（3項目の点には入れない。歩合に使う）。from＝その等級から記録する
  const REVIEW_RECORDS = [
    { id: 'retail', from: 3, name: ['店販の売上', 'Retail sales', 'Doanh số bán lẻ'] },
    { id: 'requests', from: 5, name: ['指名（人）', 'Requests (guests)', 'Khách chọn đích danh (người)'] },
    { id: 'repeats', from: 5, name: ['再来店（人）', 'Repeat visits (guests)', 'Khách quay lại (người)'] },
    { id: 'own', from: 5, name: ['担当の売上', 'Your own sales', 'Doanh thu cá nhân'] }
  ];
  const REVIEW_RECORDS_NOTE = ['3項目の点には入れず、別に記録する。等級3以上は店販の売上（歩合に使う）。等級5は指名・再来店・担当の売上も記録する（案）', 'Recorded apart from the 3 items. From level 3: retail sales (used for commission). Level 5 also records requests, repeat visits and own sales (proposal)', 'Ghi riêng ngoài 3 mục. Từ bậc 3: doanh số bán lẻ (tính vào hoa hồng). Bậc 5: ghi riêng thêm khách chọn đích danh, khách quay lại, doanh thu cá nhân (đề xuất)'];

  const TOP = LEVELS.length;
  // 項目の版。STEPS の項目を足す・消す・並べ替えたら、1つ上げる（前に出した本人コードを「古い」と見分けるため。tests が見張る）
  const VERSION = 1;
  const level = n => LEVELS.find(l => l.level === n) || null;
  const stepFrom = n => STEPS.find(s => s.from === n) || null;
  const allItems = () => STEPS.flatMap(s => s.items.map(it => Object.assign({ from: s.from }, it)));

  const api = { LEVELS, STEPS, COMMON, NO_SALES_TARGET, COMMISSION, REVIEW_ITEMS, REVIEW_SCALE, REVIEW_BASICS, REVIEW_RULE, PAY_STEPS, CRITERIA, BASICS, RULES, REVIEW_RECORDS, REVIEW_RECORDS_NOTE, TOP, VERSION, level, stepFrom, allItems };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (root.HR = root.HR || {}).ladder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
