"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Sparkles } from "lucide-react";
import { useLang } from "./LanguageProvider";

const MODES = [
  {
    id: "classic",
    badge: "👑 Classic",
    titleEn: "Classic Royal Ludo",
    titleHi: "क्लासिक रॉयल लूडो",
    stepsEn: [
      "Roll a 6 to unlock a token from your home base onto your colored Start square.",
      "Move clockwise around the 52-cell track and reach your colored Home column.",
      "Star (★) & colored Start squares are SAFE — tokens cannot be captured there.",
      "Capture opponent tokens on normal cells to send them back & earn a Bonus Roll!",
      "Bring all 4 tokens to the center Home with exact dice rolls to win!",
    ],
    stepsHi: [
      "अपनी गोटी घर से बाहर निकालने के लिए पासे पर 6 लाएं।",
      "बोर्ड के चारों ओर घड़ी की दिशा में चलें और अपनी रंगीन होम लेन में प्रवेश करें।",
      "स्टार (★) और स्टार्ट खाने सुरक्षित (SAFE) हैं — यहाँ कोई गोटी नहीं कटती।",
      "विपक्षी गोटी काटने पर आपको एक अतिरिक्त (Bonus) चांस मिलता है!",
      "चारों गोटियां सही नंबर से बीच वाले होम में पहुँचाकर मैच जीतें!",
    ],
  },
  {
    id: "rush",
    badge: "⚡ Rush",
    titleEn: "Rush Mode (Fast 2-Token)",
    titleHi: "रश मोड (तेज़ 2-गोटी मैच)",
    stepsEn: [
      "Every player starts with 1 token already unlocked on their Start cell!",
      "Only 2 tokens need to reach Home to win — perfect for quick 3-minute matches!",
      "All captures, safe stars, and extra rolls on 6 apply just like Classic.",
    ],
    stepsHi: [
      "हर खिलाड़ी की 1 गोटी पहले से ही स्टार्ट खाने पर खुली होती है!",
      "जीतने के लिए सिर्फ 2 गोटियां होम पहुँचाना काफी है — सुपर फास्ट 3-मिनट मैच!",
      "बाकी सारे नियम (कट, सेफ स्टार, 6 पर एक्स्ट्रा रोल) क्लासिक जैसे ही हैं।",
    ],
  },
  {
    id: "magic",
    badge: "✨ Magic",
    titleEn: "Magic Power-Up Ludo",
    titleHi: "मैजिक पावर-अप लूडो",
    stepsEn: [
      "6 glowing purple '?' Mystery Cells appear on the outer track!",
      "🛡️ Royal Shield: Protects that token from the next opponent capture!",
      "⚡ Turbo Boost: Instantly hops forward +2 extra cells!",
      "🎲 Magic Bonus Roll: Gives you an instant extra turn!",
    ],
    stepsHi: [
      "बोर्ड पर 6 चमकते हुए बैंगनी '?' मिस्ट्री खाने होते हैं!",
      "🛡️ रॉयल शील्ड: आपकी गोटी अगले कट से सुरक्षित हो जाती है!",
      "⚡ टर्बो बूस्ट: गोटी तुरंत +2 खाने आगे उछल जाती है!",
      "🎲 मैजिक बोनस रोल: तुरंत एक और पासा फेंकने का मौका मिलता है!",
    ],
  },
  {
    id: "team2v2",
    badge: "🤝 2v2",
    titleEn: "2v2 Team Up",
    titleHi: "2v2 टीम अप मोड",
    stepsEn: [
      "Red + Yellow form Team A; Green + Blue form Team B!",
      "Teammates NEVER capture each other — share cells safely together.",
      "Your team wins together as soon as both partners bring all tokens Home!",
    ],
    stepsHi: [
      "लाल + पीला (टीम A) और हरा + नीला (टीम B) साथ मिलकर खेलते हैं!",
      "टीम के साथी एक-दूसरे की गोटी कभी नहीं काटते।",
      "जैसे ही दोनों साथियों की गोटियां होम पहुँचती हैं, पूरी टीम जीतती है!",
    ],
  },
  {
    id: "snakes",
    badge: "🐍 Snakes",
    titleEn: "Snakes & Ladders (Saanp Seedhi)",
    titleHi: "साँप सीढ़ी (Snakes & Ladders)",
    stepsEn: [
      "Race from Square 1 to Square 100 on the 10×10 Royal Board!",
      "Land at the bottom of a Golden Ladder (🪜) to climb straight up.",
      "Avoid Snake heads (🐍) or you'll slide down to the tail!",
      "Roll the exact number to land on 100 and claim +75 Royal Coins vs AI!",
    ],
    stepsHi: [
      "10×10 रॉयल बोर्ड पर खाना 1 से खाना 100 तक सबसे पहले पहुँचें!",
      "सुनहरी सीढ़ी (🪜) के नीचे आने पर सीधे ऊपर चढ़ जाएं।",
      "साँप के मुंह (🐍) से बचें वरना पूंछ तक फिसल जाएंगे!",
      "बिल्कुल सही नंबर से 100 पर पहुँचकर जीतें और +75 कॉइन्स पाएं!",
    ],
  },
];

export default function HowToPlayClient() {
  const { lang, toggleLang } = useLang();
  const [active, setActive] = useState("classic");
  const current = MODES.find((m) => m.id === active) || MODES[0];
  const steps = lang === "hi" ? current.stepsHi : current.stepsEn;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-gold-500/20 text-gold-300">
            <BookOpen className="w-3.5 h-3.5" /> Interactive Guide
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-1.5">
            {lang === "hi" ? "खेलने के नियम (How to Play)" : "How to Play Ludo Royal"}
          </h1>
        </div>
        <button
          type="button"
          onClick={toggleLang}
          className="px-4 py-2 rounded-xl bg-gold-500/20 border border-gold-400/40 text-gold-300 text-xs font-black"
        >
          {lang === "hi" ? "Switch to English (EN)" : "हिन्दी में पढ़ें (HI)"}
        </button>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setActive(m.id)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-black transition ${
              active === m.id
                ? "bg-gold-500 text-royal-950 border-gold-400 shadow-gold"
                : "bg-royal-900 border-white/10 text-slate-300"
            }`}
          >
            {m.badge}
          </button>
        ))}
      </div>

      {/* Rules Card */}
      <div className="rounded-3xl bg-royal-900/95 border border-gold-400/35 p-5 sm:p-6 space-y-4 shadow-royal">
        <h2 className="text-xl font-black text-gold-300 flex items-center gap-2">
          <Sparkles className="w-5 h-5" />
          {lang === "hi" ? current.titleHi : current.titleEn}
        </h2>
        <ol className="space-y-3">
          {steps.map((step, i) => (
            <li
              key={i}
              className="flex items-start gap-3 p-3 rounded-2xl bg-royal-950/75 border border-white/5 text-xs sm:text-sm text-slate-100 leading-relaxed"
            >
              <span className="w-6 h-6 rounded-full bg-gold-500/20 text-gold-300 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap gap-2 pt-2">
          <Link
            href={active === "snakes" ? "/snakes" : "/lobby"}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs shadow-gold"
          >
            {lang === "hi" ? "अभी खेलें →" : "Play Now →"}
          </Link>
          <Link
            href="/"
            className="px-4 py-2.5 rounded-xl bg-royal-800 border border-white/10 text-white font-bold text-xs"
          >
            ← {lang === "hi" ? "होम" : "Home"}
          </Link>
        </div>
      </div>
    </div>
  );
}
