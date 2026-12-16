import { createContext, useContext, useEffect, useState } from "react";

// Every screen is bilingual: farmer, hub, buyer, order and admin.
// UI text lives in `dict`; names and phrases that come from data live in `bnData`.
export const dict = {
  en: {
    "mockup": "mockup",
    "kg": "kg",
    "perKg": "/kg",
    "next": "Next in the demo",
    "skip": "Skip to content",

    "home.kicker": "Brinjal: ৳12 at a Bogura haat, ৳60 in Dhaka the next morning",
    "home.titleA": "Skip the three middlemen.",
    "home.titleB": "Keep ৳10 more on every kilo.",
    "home.lede":
      "ShebaKrishi gives farmers a village collection hub, an AI quality grade and a direct order from a city buyer. In our sample, a kilo of tomatoes pays the farmer ৳40 and costs the buyer ৳46.",
    "home.source": "Source: Prothom Alo, 14 March 2026. A reporter rode the truck from Bogura to Dhaka.",
    "home.ctaFarmer": "Start the demo as a farmer",
    "home.ctaBuyer": "Open the buyer catalogue",
    "home.try": "Try each role",
    "home.path": "The demo, step by step",
    "ladder.today": "Today, through three middlemen",
    "ladder.with": "With ShebaKrishi, hub to buyer",
    "ladder.farmer": "Farmer",
    "ladder.faria": "Faria",
    "ladder.bepari": "Bepari",
    "ladder.aratdar": "Aratdar",
    "ladder.hub": "Hub agent",
    "ladder.van": "Delivery",
    "ladder.platform": "ShebaKrishi",
    "ladder.buyerPays": "Buyer pays",
    "ladder.gain": "{x} more per kilo for the farmer, {y} less for the buyer",
    "ladder.note": "Price per kilo of tomatoes. Sample figures for the mockup.",

    "role.farmer": "Farmer",
    "role.farmer.desc": "Check today's fair price and the 7-day forecast before selling.",
    "role.hub": "Hub agent",
    "role.hub.desc": "Weigh a farmer's lot, photograph it and get an AI quality grade.",
    "role.buyer": "Buyer",
    "role.buyer.desc": "Order graded produce pooled from many farmers and track the van.",
    "role.admin": "Admin",
    "role.admin.desc": "Watch orders, hubs, farmer income and model targets.",
    "role.open": "Open",

    "demo.step1": "Farmer checks the fair price",
    "demo.step2": "Hub agent grades the lot from a photo",
    "demo.step3": "Buyer orders 200 kg, pooled from 4 farmers",
    "demo.step4": "Van delivers and farmers are paid",

    "nav.prices": "Prices",
    "nav.myLots": "My lots",
    "nav.newLot": "New lot",
    "nav.lastGrade": "Last grade",
    "nav.catalogue": "Catalogue",
    "nav.orders": "Orders",
    "nav.dashboard": "Dashboard",

    "footer.sample":
      "Static mockup for Aethermind 2026, Round 1. Names, prices, grades and forecasts are sample data.",
    "footer.sdg": "Built for UN SDG target 2.3: incomes of small-scale food producers.",

    "farmer.hello": "Good morning, Rahim",
    "farmer.location": "Saturia, Manikganj",
    "farmer.fairToday": "Fair price today",
    "farmer.paikarOffer": "Paikar offer",
    "farmer.gain": "{x} more per kg than the paikar offer",
    "advice.sell": "Sell now",
    "advice.hold": "Hold 3 days",
    "advice.tomato": "Prices should rise about 11% this week. Tomatoes keep 3 to 4 days in shade.",
    "advice.mango": "Prices should fall about 6% next week as more fruit reaches the market.",
    "advice.papaya": "Prices are steady. Waiting will not earn more, and ripe papaya spoils in 2 to 3 days.",
    "advice.apple": "Prices should rise about 4% this week. Apples keep about a week in a cool place.",
    "farmer.forecast": "Next 7 days",
    "farmer.actual": "Market price",
    "farmer.forecastLine": "Forecast",
    "farmer.range": "Likely range",
    "farmer.rangeTo": "{x} to {y}",
    "farmer.today": "Today",
    "farmer.source": "Forecast from Department of Agricultural Marketing daily prices",
    "farmer.nearestHub": "Nearest collection hub",
    "farmer.hubInfo": "Saturia Hub, 2.1 km away, open until 5 PM",
    "farmer.directions": "Directions",

    "lots.title": "My lots",
    "lots.month": "Earned in the last 30 days",
    "lots.extra": "{x} more than paikar prices",
    "lots.status.graded": "Graded",
    "lots.status.inOrder": "In an order",
    "lots.status.paid": "Paid by bKash",
    "lots.status.waiting": "Waiting for a buyer",

    "hub.title": "Saturia Hub",
    "hub.agent": "Agent: Jamal Hossain",
    "hub.todayLots": "Lots today",
    "hub.todayKg": "Kg received",
    "hub.farmersServed": "Farmers today",
    "hub.newLot": "Record a new lot",
    "hub.farmer": "Farmer",
    "hub.crop": "Crop",
    "hub.weight": "Weight (kg)",
    "hub.weightError": "Enter a weight from 1 to 2,000 kg.",
    "hub.photo": "Lot photo",
    "hub.yourPhoto": "Your photo",
    "hub.photoAdded": "Photo added to this lot",
    "hub.takePhoto": "Take or upload a photo",
    "hub.sampleUsed": "Sample photo",
    "hub.grade": "Grade this lot",

    "grade.analysing": "Checking colour, size and defects",
    "grade.title": "Quality grade",
    "grade.label": "Grade",
    "grade.premium": "Premium",
    "grade.confidence": "Model confidence",
    "grade.checks": "What the model checked",
    "grade.colour": "Even colour across the lot",
    "grade.size": "Size within the Grade A range",
    "grade.bruise": "No cracks or bruises",
    "grade.rot": "Small soft spot on 2 pieces",
    "grade.price": "Price for this grade",
    "grade.farmerGets": "Farmer receives",
    "grade.publish": "Publish to buyers",
    "grade.retake": "Retake photo",
    "grade.note": "Sample result. The grading model is trained in the build round, Dec 11 to 20.",

    "offers.loading": "Loading today's lots",
    "offers.error": "We could not load today's lots. Check your connection and try again.",
    "offers.retry": "Try again",
    "offers.noPrice": "Price not set yet",
    "offers.harvested": "Harvested {when}, photo-graded at the hub",
    "offers.graded": "Photo-graded {when}",
    "ago.now": "just now",
    "ago.min": "{n} min ago",
    "ago.hour": "{n} h ago",
    "ago.day": "{n} d ago",

    "order.title": "Confirm your order",
    "order.intro": "Check the lot, set your quantity, then place the order.",
    "order.summary": "Order summary",
    "order.kgLabel": "Quantity in kg",
    "order.kgHelp": "Enter 10 to {max} kg, in steps of 10.",
    "order.available": "{kg} kg available",
    "order.estTotal": "Estimated total",
    "order.place": "Place order",
    "order.placing": "Placing your order",
    "order.takeAvailable": "Order {kg} kg instead",
    "order.err.supply": "Only {kg} kg is left of this lot.",
    "order.err.price": "The price changed to {price} per kg. Check the total, then place the order again.",
    "order.err.capacity": "This order is too big for one delivery run. Split it into smaller orders.",
    "order.err.network": "We could not reach the server. Check your connection and place the order again. Retrying will not create a second order.",
    "order.err.auth": "Log in as a buyer to place orders.",
    "order.err.generic": "The order could not be placed. Try again in a moment.",
    "order.notFound": "We could not find that lot. Pick one from the catalogue.",
    "order.backCatalogue": "Back to the catalogue",
    "order.placedTitle": "Order {id} placed",
    "order.state.placed": "Placed",
    "order.state.scheduled": "Scheduled",
    "order.state.in_transit": "On the way",
    "order.state.delivered": "Delivered",
    "order.state.cancelled": "Cancelled",
    "order.splitTitle": "Where your money goes",
    "order.youPay": "You pay",
    "order.toFarmers": "Farmers",
    "order.toHubs": "Hubs",
    "order.toDelivery": "Delivery",
    "order.toPlatform": "Platform",
    "order.poolTitle": "Pooled from {n} lots",
    "order.farmer": "Farmer",
    "order.hub": "Hub",
    "order.lot": "Lot",
    "order.track": "Track this order",
  },
  bn: {
    "mockup": "মকআপ",
    "kg": "কেজি",
    "perKg": "/কেজি",
    "next": "ডেমোর পরের ধাপ",
    "skip": "মূল অংশে যান",

    "home.kicker": "বেগুন: বগুড়ার হাটে ৳১২, পরদিন সকালে ঢাকায় ৳৬০",
    "home.titleA": "তিন মধ্যস্বত্বভোগী বাদ।",
    "home.titleB": "প্রতি কেজিতে কৃষকের ৳১০ বেশি।",
    "home.lede":
      "সেবাকৃষি কৃষককে দেয় গ্রামের সংগ্রহ হাব, এআই দিয়ে মান যাচাই আর শহরের ক্রেতার সরাসরি অর্ডার। আমাদের নমুনায় এক কেজি টমেটোতে কৃষক পান ৳৪০, ক্রেতা দেন ৳৪৬।",
    "home.source": "সূত্র: প্রথম আলো, ১৪ মার্চ ২০২৬। একজন প্রতিবেদক বগুড়া থেকে ঢাকা পর্যন্ত ট্রাকে চড়ে দেখেছেন।",
    "home.ctaFarmer": "কৃষক হিসেবে ডেমো শুরু করুন",
    "home.ctaBuyer": "ক্রেতার ক্যাটালগ খুলুন",
    "home.try": "প্রতিটি ভূমিকা ঘুরে দেখুন",
    "home.path": "ধাপে ধাপে ডেমো",
    "ladder.today": "এখন, তিন স্তরের মধ্যস্বত্বভোগীর হাত ঘুরে",
    "ladder.with": "সেবাকৃষিতে, হাব থেকে সরাসরি ক্রেতা",
    "ladder.farmer": "কৃষক",
    "ladder.faria": "ফড়িয়া",
    "ladder.bepari": "ব্যাপারী",
    "ladder.aratdar": "আড়তদার",
    "ladder.hub": "হাব এজেন্ট",
    "ladder.van": "ডেলিভারি",
    "ladder.platform": "সেবাকৃষি",
    "ladder.buyerPays": "ক্রেতা দেন",
    "ladder.gain": "কৃষক কেজিতে {x} বেশি পান, ক্রেতা {y} কম দেন",
    "ladder.note": "প্রতি কেজি টমেটোর দাম। মকআপের নমুনা হিসাব।",

    "role.farmer": "কৃষক",
    "role.farmer.desc": "বিক্রির আগে আজকের ন্যায্য দাম ও ৭ দিনের পূর্বাভাস দেখুন।",
    "role.hub": "হাব এজেন্ট",
    "role.hub.desc": "কৃষকের লট ওজন করুন, ছবি তুলুন, এআই দিয়ে মান যাচাই করুন।",
    "role.buyer": "ক্রেতা",
    "role.buyer.desc": "অনেক কৃষকের কাছ থেকে একসাথে গ্রেড করা পণ্য অর্ডার করুন, গাড়ি ট্র্যাক করুন।",
    "role.admin": "অ্যাডমিন",
    "role.admin.desc": "অর্ডার, হাব, কৃষকের আয় ও মডেলের লক্ষ্য দেখুন।",
    "role.open": "খুলুন",

    "demo.step1": "কৃষক ন্যায্য দাম দেখেন",
    "demo.step2": "হাব এজেন্ট ছবি দিয়ে লট গ্রেড করেন",
    "demo.step3": "ক্রেতা ২০০ কেজি অর্ডার দেন, ৪ জন কৃষক থেকে",
    "demo.step4": "গাড়ি পৌঁছায়, কৃষক টাকা পান",

    "nav.prices": "দাম",
    "nav.myLots": "আমার লট",
    "nav.newLot": "নতুন লট",
    "nav.lastGrade": "শেষ গ্রেড",
    "nav.catalogue": "ক্যাটালগ",
    "nav.orders": "অর্ডার",
    "nav.dashboard": "ড্যাশবোর্ড",

    "footer.sample": "অ্যাথারমাইন্ড ২০২৬, প্রথম রাউন্ডের স্ট্যাটিক মকআপ। নাম, দাম, গ্রেড ও পূর্বাভাস নমুনা তথ্য।",
    "footer.sdg": "জাতিসংঘের টেকসই উন্নয়ন লক্ষ্য ২.৩: ক্ষুদ্র খাদ্য উৎপাদকের আয়।",

    "farmer.hello": "শুভ সকাল, রহিম",
    "farmer.location": "সাটুরিয়া, মানিকগঞ্জ",
    "farmer.fairToday": "আজকের ন্যায্য দাম",
    "farmer.paikarOffer": "পাইকারের দাম",
    "farmer.gain": "পাইকারের দামের চেয়ে কেজিতে {x} বেশি",
    "advice.sell": "এখনই বিক্রি করুন",
    "advice.hold": "৩ দিন অপেক্ষা করুন",
    "advice.tomato": "এই সপ্তাহে দাম প্রায় ১১% বাড়তে পারে। ছায়ায় টমেটো ৩ থেকে ৪ দিন ভালো থাকে।",
    "advice.mango": "বাজারে আরও ফল আসায় আগামী সপ্তাহে দাম প্রায় ৬% কমতে পারে।",
    "advice.papaya": "দাম স্থির। অপেক্ষা করে বেশি পাওয়া যাবে না, আর পাকা পেঁপে ২ থেকে ৩ দিনে নষ্ট হয়।",
    "advice.apple": "এই সপ্তাহে দাম প্রায় ৪% বাড়তে পারে। ঠান্ডা জায়গায় আপেল প্রায় এক সপ্তাহ ভালো থাকে।",
    "farmer.forecast": "আগামী ৭ দিন",
    "farmer.actual": "বাজার দাম",
    "farmer.forecastLine": "পূর্বাভাস",
    "farmer.range": "সম্ভাব্য সীমা",
    "farmer.rangeTo": "{x} থেকে {y}",
    "farmer.today": "আজ",
    "farmer.source": "কৃষি বিপণন অধিদপ্তরের দৈনিক দামের ভিত্তিতে পূর্বাভাস",
    "farmer.nearestHub": "নিকটতম সংগ্রহ হাব",
    "farmer.hubInfo": "সাটুরিয়া হাব, ২.১ কিমি দূরে, বিকেল ৫টা পর্যন্ত খোলা",
    "farmer.directions": "পথ দেখুন",

    "lots.title": "আমার লট",
    "lots.month": "গত ৩০ দিনের আয়",
    "lots.extra": "পাইকারের দামের চেয়ে {x} বেশি",
    "lots.status.graded": "গ্রেড হয়েছে",
    "lots.status.inOrder": "অর্ডারে আছে",
    "lots.status.paid": "বিকাশে পরিশোধিত",
    "lots.status.waiting": "ক্রেতার অপেক্ষায়",

    "hub.title": "সাটুরিয়া হাব",
    "hub.agent": "এজেন্ট: জামাল হোসেন",
    "hub.todayLots": "আজকের লট",
    "hub.todayKg": "গৃহীত কেজি",
    "hub.farmersServed": "আজকের কৃষক",
    "hub.newLot": "নতুন লট নথিভুক্ত করুন",
    "hub.farmer": "কৃষক",
    "hub.crop": "ফসল",
    "hub.weight": "ওজন (কেজি)",
    "hub.weightError": "১ থেকে ২,০০০ কেজির মধ্যে ওজন লিখুন।",
    "hub.photo": "লটের ছবি",
    "hub.yourPhoto": "আপনার ছবি",
    "hub.photoAdded": "লটে ছবি যোগ হয়েছে",
    "hub.takePhoto": "ছবি তুলুন বা আপলোড করুন",
    "hub.sampleUsed": "নমুনা ছবি",
    "hub.grade": "এই লট গ্রেড করুন",

    "grade.analysing": "রং, আকার ও দাগ যাচাই হচ্ছে",
    "grade.title": "মান যাচাই",
    "grade.label": "গ্রেড",
    "grade.premium": "প্রিমিয়াম",
    "grade.confidence": "মডেলের আস্থার মাত্রা",
    "grade.checks": "মডেল যা যাচাই করেছে",
    "grade.colour": "পুরো লটে সমান রং",
    "grade.size": "আকার গ্রেড এ সীমার মধ্যে",
    "grade.bruise": "ফাটল বা থেঁতলানো নেই",
    "grade.rot": "২টিতে ছোট নরম দাগ",
    "grade.price": "এই গ্রেডের দাম",
    "grade.farmerGets": "কৃষক পাবেন",
    "grade.publish": "ক্রেতাদের জন্য প্রকাশ করুন",
    "grade.retake": "আবার ছবি তুলুন",
    "grade.note": "নমুনা ফলাফল। গ্রেডিং মডেল তৈরি হবে বিল্ড রাউন্ডে, ১১ থেকে ২০ ডিসেম্বর।",

    "offers.loading": "আজকের লট আনা হচ্ছে",
    "offers.error": "আজকের লট আনা যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।",
    "offers.retry": "আবার চেষ্টা করুন",
    "offers.noPrice": "দাম এখনও ঠিক হয়নি",
    "offers.harvested": "তোলা হয়েছে {when}, হাবে ছবি দেখে গ্রেড করা",
    "offers.graded": "ছবি দেখে গ্রেড করা হয়েছে {when}",
    "ago.now": "এইমাত্র",
    "ago.min": "{n} মিনিট আগে",
    "ago.hour": "{n} ঘণ্টা আগে",
    "ago.day": "{n} দিন আগে",

    "order.title": "অর্ডার নিশ্চিত করুন",
    "order.intro": "লট দেখুন, পরিমাণ ঠিক করুন, তারপর অর্ডার দিন।",
    "order.summary": "অর্ডারের সারাংশ",
    "order.kgLabel": "পরিমাণ (কেজি)",
    "order.kgHelp": "১০ থেকে {max} কেজির মধ্যে, ১০ কেজির ধাপে লিখুন।",
    "order.available": "{kg} কেজি আছে",
    "order.estTotal": "আনুমানিক মোট",
    "order.place": "অর্ডার দিন",
    "order.placing": "অর্ডার দেওয়া হচ্ছে",
    "order.takeAvailable": "বদলে {kg} কেজি অর্ডার করুন",
    "order.err.supply": "এই লটে মাত্র {kg} কেজি আছে।",
    "order.err.price": "দাম বদলে প্রতি কেজি {price} হয়েছে। মোট দেখে আবার অর্ডার দিন।",
    "order.err.capacity": "একটি ডেলিভারি গাড়ির জন্য অর্ডারটি অনেক বড়। ছোট ছোট অর্ডারে ভাগ করুন।",
    "order.err.network": "সার্ভারে পৌঁছানো যায়নি। সংযোগ দেখে আবার অর্ডার দিন। আবার চেষ্টা করলে দ্বিতীয় অর্ডার হবে না।",
    "order.err.auth": "অর্ডার দিতে ক্রেতা হিসেবে লগইন করুন।",
    "order.err.generic": "অর্ডার দেওয়া যায়নি। একটু পরে আবার চেষ্টা করুন।",
    "order.notFound": "লটটি পাওয়া যায়নি। ক্যাটালগ থেকে একটি বেছে নিন।",
    "order.backCatalogue": "ক্যাটালগে ফিরে যান",
    "order.placedTitle": "অর্ডার {id} দেওয়া হয়েছে",
    "order.state.placed": "অর্ডার হয়েছে",
    "order.state.scheduled": "সময় ঠিক হয়েছে",
    "order.state.in_transit": "পথে আছে",
    "order.state.delivered": "পৌঁছেছে",
    "order.state.cancelled": "বাতিল",
    "order.splitTitle": "আপনার টাকা কোথায় যায়",
    "order.youPay": "আপনি দেবেন",
    "order.toFarmers": "কৃষক",
    "order.toHubs": "হাব",
    "order.toDelivery": "ডেলিভারি",
    "order.toPlatform": "প্ল্যাটফর্ম",
    "order.poolTitle": "{n}টি লট থেকে একত্র করা",
    "order.farmer": "কৃষক",
    "order.hub": "হাব",
    "order.lot": "লট",
    "order.track": "অর্ডার ট্র্যাক করুন",
  },
};

// Bangla for the names and phrases that arrive as mock data (and, later, from the API).
// Unknown strings fall back to the English text, so a new row never renders blank.
export const bnData = {
  "Today": "আজ",
  "Yesterday": "গতকাল",
  "2 days ago": "২ দিন আগে",
  "Rahim Uddin": "রহিম উদ্দিন",
  "Amena Begum": "আমেনা বেগম",
  "Karim Mia": "করিম মিয়া",
  "Shefali Khatun": "শেফালী খাতুন",
  "Green Bowl Restaurant, Banani": "গ্রিন বোল রেস্টুরেন্ট, বনানী",
  "Saturia Hub": "সাটুরিয়া হাব",
  "Singair Hub": "সিংগাইর হাব",
  "Ghior Hub": "ঘিওর হাব",
  "Shibalaya Hub": "শিবালয় হাব",
  "Saturia": "সাটুরিয়া",
  "Singair": "সিংগাইর",
  "Ghior": "ঘিওর",
  "Shibalaya": "শিবালয়",
  "Saturia, Singair": "সাটুরিয়া, সিংগাইর",
  "Shibalaya, Harirampur": "শিবালয়, হরিরামপুর",
  "Daulatpur": "দৌলতপুর",
  "Jamal Hossain": "জামাল হোসেন",
  "Nasima Akter": "নাসিমা আক্তার",
  "Sohel Rana": "সোহেল রানা",
  "Rupa Das": "রূপা দাস",
  "Order placed": "অর্ডার দেওয়া হয়েছে",
  "Pooled from 4 lots at 2 hubs": "২টি হাবের ৪টি লট থেকে পুল করা হয়েছে",
  "Picked up at Saturia Hub (110 kg)": "সাটুরিয়া হাব থেকে তোলা হয়েছে (১১০ কেজি)",
  "Picked up at Singair Hub (90 kg)": "সিংগাইর হাব থেকে তোলা হয়েছে (৯০ কেজি)",
  "On the way, near Savar": "পথে আছে, সাভারের কাছে",
  "Expected delivery in Banani": "বনানীতে পৌঁছানোর সম্ভাব্য সময়",
  "Now": "এখন",
  "Order value this month": "এই মাসের অর্ডারের মূল্য",
  "Active farmers": "সক্রিয় কৃষক",
  "Farmer price vs paikar": "পাইকারের তুলনায় কৃষকের দাম",
  "Spoilage per delivery run": "প্রতি ডেলিভারি রানে নষ্ট",
  "\u09f318.6 lakh": "৳১৮.৬ লাখ",
  "+14% vs last month": "গত মাসের চেয়ে +১৪%",
  "across 10 hubs": "১০টি হাব মিলিয়ে",
  "average uplift per kg": "কেজিতে গড় বাড়তি আয়",
  "down from 5.4%": "আগে ছিল ৫.৪%",
  "Price forecast": "দামের পূর্বাভাস",
  "Photo grading": "ছবি দিয়ে গ্রেডিং",
  "Pooling and routing": "পুলিং ও রুট",
  "LightGBM vs seasonal-naive baseline": "LightGBM বনাম মৌসুমি-নাইভ বেসলাইন",
  "MobileNetV3, transfer learning": "MobileNetV3, ট্রান্সফার লার্নিং",
  "Assignment heuristic + OR-Tools": "অ্যাসাইনমেন্ট হিউরিস্টিক + OR-Tools",
  "Error (MAPE)": "ত্রুটি (MAPE)",
  "Accuracy on held-out photos": "আলাদা রাখা ছবিতে নির্ভুলতা",
  "Km saved vs separate trips": "আলাদা ট্রিপের তুলনায় কত কিমি সাশ্রয়",
  "under 10%": "১০%-এর কম",
  "over 85%": "৮৫%-এর বেশি",
  "over 30%": "৩০%-এর বেশি",
  "On the way": "পথে আছে",
  "Loading": "লোড হচ্ছে",
  "Delivered": "পৌঁছেছে",
};


const bnDigits = "০১২৩৪৫৬৭৮৯";
const toBnDigits = (s) => String(s).replace(/[0-9]/g, (c) => bnDigits[c]);
const bnMonths = {
  Jan: "জানু", Feb: "ফেব্রু", Mar: "মার্চ", Apr: "এপ্রিল", May: "মে", Jun: "জুন",
  Jul: "জুলাই", Aug: "আগস্ট", Sep: "সেপ্টে", Oct: "অক্টো", Nov: "নভে", Dec: "ডিসে",
};

const LangContext = createContext(null);

function readStoredLang() {
  try {
    return localStorage.getItem("lang") === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

export function LangProvider({ children }) {
  const [lang, setLang] = useState(readStoredLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === "bn" ? "সেবাকৃষি মকআপ" : "ShebaKrishi mockup";
    try {
      localStorage.setItem("lang", lang);
    } catch {
      /* storage unavailable: the choice lasts for this visit only */
    }
  }, [lang]);

  const t = (key, vars) => {
    const s = dict[lang][key] ?? dict.en[key] ?? key;
    return vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k]) : s;
  };
  // Numbers in the reader's script: 1,250 -> ১,২৫০ in Bangla.
  const num = (n) => {
    const s = typeof n === "number" ? n.toLocaleString("en-IN") : String(n);
    return lang === "bn" ? toBnDigits(s) : s;
  };
  const money = (n) => "৳" + num(n);
  // Mock dates are "Dec 3"; Bangla readers get "৩ ডিসে".
  const day = (s) => {
    if (lang !== "bn") return s;
    const [m, d] = s.split(" ");
    return `${num(d)} ${bnMonths[m] ?? m}`;
  };

  // Names and phrases from data: "Saturia Hub" -> "সাটুরিয়া হাব". Digits follow the reader's script.
  // Grade letters in the reader's script: A -> এ in Bangla.
  const grade = (g) => (lang === "bn" ? { A: "এ", B: "বি", C: "সি" }[g] ?? g : g);
  const d = (s) => (lang === "bn" ? toBnDigits(bnData[s] ?? s) : s);
  // Mock times are "9:10 AM"; Bangla readers get the part of day first: "সকাল ৯:১০".
  const time = (s) => {
    const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(s);
    if (lang !== "bn" || !m) return d(s);
    const h = Number(m[1]);
    const part = m[3] === "AM" ? (h < 5 ? "ভোর" : "সকাল") : h === 12 || h <= 2 ? "দুপুর" : h <= 5 ? "বিকেল" : "সন্ধ্যা";
    return `${part} ${toBnDigits(`${m[1]}:${m[2]}`)}`;
  };

  return <LangContext.Provider value={{ lang, setLang, t, num, money, day, d, time, grade }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}
