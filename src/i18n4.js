// 段階4で加わった文。並び順は KEYS4 のとおり。駅名はすべて架空で、満員電車のことば
export const KEYS4 = ['rush', 'ru0', 'ru1', 'ru2', 'ru3', 'ru4', 'ru5', 'rushTip', 'sound', 'privacy'];
export const T4 = {
ja: ['朝ラッシュ', 'ぎゅうぎゅう', '足ふんだ', 'つり革どこ', 'メガネくもる', 'かばん行方不明', '降りまーす！', '階段は3つ。地下からも人が来る', '音', 'プライバシーポリシー'],
en: ['Morning Rush', 'Squeeze In', 'Sorry, Your Foot', 'No Strap Left', 'Foggy Glasses', 'Where’s My Bag', 'Getting Off!', 'Three stairways. People come up from below too', 'Sound', 'Privacy policy'],
es: ['Hora Punta', 'Apretujados', 'Perdón, el Pie', 'Sin Agarradero', 'Gafas Empañadas', '¿Y mi Bolso?', '¡Yo Bajo Aquí!', 'Hay tres escaleras. También suben desde abajo', 'Sonido', 'Política de privacidad'],
pt: ['Hora do Rush', 'Aperto Total', 'Desculpa o Pé', 'Sem Alça', 'Óculos Embaçados', 'Cadê Minha Bolsa', 'Vou Descer!', 'São três escadas. Também vem gente de baixo', 'Som', 'Política de privacidade'],
de: ['Morgenverkehr', 'Dicht an Dicht', 'Tschuldigung, Fuß', 'Keine Schlaufe Frei', 'Brille Beschlagen', 'Wo ist die Tasche', 'Ich Muss Raus!', 'Drei Treppen. Auch von unten kommen Leute', 'Ton', 'Datenschutz'],
fr: ['Heure de Pointe', 'Serrés-Serrés', 'Pardon, le Pied', 'Plus de Poignée', 'Lunettes Embuées', 'Où est mon Sac', 'Je Descends !', 'Trois escaliers. On arrive aussi d’en bas', 'Son', 'Politique de confidentialité'],
it: ['Ora di Punta', 'Stretti Stretti', 'Scusi, il Piede', 'Niente Maniglia', 'Occhiali Appannati', 'Dov’è la Borsa', 'Devo Scendere!', 'Tre scale. Si arriva anche da sotto', 'Audio', 'Informativa sulla privacy'],
ko: ['출근길 러시', '꽉꽉', '발 밟았다', '손잡이 어디', '안경에 김', '가방 실종', '내릴게요!', '계단은 3개. 지하에서도 사람이 와요', '소리', '개인정보 처리방침'],
'zh-Hant': ['早晨尖峰', '擠爆了', '踩到腳了', '吊環在哪', '眼鏡起霧', '包包不見了', '我要下車！', '樓梯有3座，地下也會有人上來', '聲音', '隱私權政策'],
id: ['Jam Sibuk Pagi', 'Berdesakan', 'Maaf, Kakinya', 'Pegangan Habis', 'Kacamata Berembun', 'Tasku Mana', 'Saya Turun!', 'Ada tiga tangga. Orang juga datang dari bawah', 'Suara', 'Kebijakan privasi'],
ru: ['Утренний час пик', 'Теснота', 'Ой, ваша нога', 'Где поручень', 'Очки запотели', 'Где моя сумка', 'Я выхожу!', 'Три лестницы. Люди идут и снизу', 'Звук', 'Конфиденциальность'],
vi: ['Giờ Cao Điểm Sáng', 'Chật Cứng', 'Xin Lỗi, Giẫm Chân', 'Hết Tay Nắm', 'Kính Mờ', 'Túi Đâu Rồi', 'Cho Tôi Xuống!', 'Có ba cầu thang. Người cũng đi lên từ bên dưới', 'Âm thanh', 'Chính sách quyền riêng tư'],
tr: ['Sabah Kalabalığı', 'Sıkış Tıkış', 'Pardon, Ayağınız', 'Tutamak Yok', 'Buğulu Gözlük', 'Çantam Nerede', 'İnecek Var!', 'Üç merdiven var. Aşağıdan da geliyorlar', 'Ses', 'Gizlilik politikası'],
th: ['ชั่วโมงเร่งด่วนเช้า', 'เบียดกันแน่น', 'เหยียบเท้าแล้ว', 'ห่วงจับอยู่ไหน', 'แว่นเป็นฝ้า', 'กระเป๋าหายไปไหน', 'ขอลงด้วย!', 'มีบันได 3 ทาง มีคนขึ้นมาจากใต้ดินด้วย', 'เสียง', 'นโยบายความเป็นส่วนตัว'],
ar: ['زحام الصباح', 'تكدّس', 'عذرًا على قدمك', 'لا مقبض فارغ', 'نظارة ضبابية', 'أين حقيبتي', 'سأنزل هنا!', 'ثلاثة سلالم. يأتي الناس من الأسفل أيضًا', 'الصوت', 'سياسة الخصوصية'],
hi: ['सुबह की भीड़', 'ठसाठस', 'पैर दब गया', 'हैंडल कहाँ है', 'धुंधला चश्मा', 'बैग कहाँ गया', 'उतरना है!', 'तीन सीढ़ियाँ हैं। लोग नीचे से भी आते हैं', 'आवाज़', 'गोपनीयता नीति'],
bn: ['সকালের ভিড়', 'ঠাসাঠাসি', 'পা মাড়িয়েছি', 'হাতল কোথায়', 'ঝাপসা চশমা', 'ব্যাগ কোথায়', 'আমি নামব!', 'তিনটি সিঁড়ি। নিচ থেকেও মানুষ আসে', 'শব্দ', 'গোপনীয়তা নীতি'],
ur: ['صبح کا رش', 'کھچا کھچ', 'پاؤں دب گیا', 'ہینڈل کہاں ہے', 'دھندلا چشمہ', 'بیگ کہاں گیا', 'مجھے اترنا ہے!', 'تین سیڑھیاں ہیں۔ لوگ نیچے سے بھی آتے ہیں', 'آواز', 'رازداری کی پالیسی'],
sw: ['Msongamano wa Asubuhi', 'Kubanana', 'Samahani, Mguu', 'Hakuna Kishikio', 'Miwani ya Ukungu', 'Mkoba Uko Wapi', 'Nashuka!', 'Ngazi ni tatu. Watu huja pia kutoka chini', 'Sauti', 'Sera ya faragha'],
ta: ['காலை நெரிசல்', 'நெருக்கடி', 'காலை மிதித்தேன்', 'கைப்பிடி எங்கே', 'மங்கிய கண்ணாடி', 'பை எங்கே போச்சு', 'நான் இறங்கணும்!', 'மூன்று படிக்கட்டுகள். கீழிருந்தும் வருவார்கள்', 'ஒலி', 'தனியுரிமைக் கொள்கை'],
};
