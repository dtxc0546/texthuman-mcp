// 常见英文 LLM 高频套话/过渡词词库，用于本地检测 AI 写作痕迹
const AI_CLICHE_PHRASES = [
  'delve into',
  'in today\'s fast-paced world',
  'in today\'s digital age',
  'it is important to note',
  'it\'s worth noting',
  'in conclusion',
  'game-changer',
  'ever-evolving landscape',
  'unlock the full potential',
  'seamlessly',
  'tapestry of',
  'testament to',
  'moreover,',
  'furthermore,',
  'additionally,',
  'notably,',
  'ultimately,',
  'comprehensive guide',
  'embark on a journey',
  'plays a crucial role',
  'a myriad of',
  'foster a sense of',
  'navigate the complexities',
  'at the end of the day',
  'leverage the power of',
];

function splitSentences(text) {
  return text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?。！？])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function tokenizeWords(text) {
  const matches = text.toLowerCase().match(/[a-z0-9']+/g);
  return matches || [];
}

function estimateSyllables(word) {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * 纯本地分析文本自然度、突发性（Burstiness）、词汇多样性与 AI 套话密度
 */
export function analyzeTextNaturalness(text) {
  const raw = String(text || '').trim();
  if (!raw) {
    return {
      error: 'Input text is empty.',
    };
  }

  const sentences = splitSentences(raw);
  const words = tokenizeWords(raw);
  const wordCount = words.length;
  const sentenceCount = Math.max(1, sentences.length);

  // 1. 句长分布与 Burstiness（句长标准差 / 均值，人类写作通常波动更大）
  const sentenceLengths = sentences.map((s) => {
    const w = tokenizeWords(s);
    return w.length > 0 ? w.length : Math.ceil(s.length / 4);
  });
  const avgSentenceLength =
    sentenceLengths.reduce((sum, n) => sum + n, 0) / sentenceLengths.length;
  const variance =
    sentenceLengths.reduce((sum, n) => sum + (n - avgSentenceLength) ** 2, 0) /
    sentenceLengths.length;
  const stdDev = Math.sqrt(variance);
  const burstiness = avgSentenceLength > 0 ? stdDev / avgSentenceLength : 0;

  // 2. 词汇多样性 (Type-Token Ratio)
  const uniqueWords = new Set(words);
  const lexicalDiversity = wordCount > 0 ? uniqueWords.size / wordCount : 0;

  // 3. Flesch Reading Ease（仅针对英文有效，中文给默认参考值）
  let fleschReadingEase = null;
  if (wordCount >= 10) {
    const totalSyllables = words.reduce((sum, w) => sum + estimateSyllables(w), 0);
    const score =
      206.835 - 1.015 * (wordCount / sentenceCount) - 84.6 * (totalSyllables / wordCount);
    fleschReadingEase = Math.max(0, Math.min(100, Number(score.toFixed(1))));
  }

  // 4. AI 高频套话命中
  const lower = raw.toLowerCase();
  const matchedCliches = AI_CLICHE_PHRASES.filter((phrase) => lower.includes(phrase));

  // 5. 句首重复度（连续多句同结构开头常见于 LLM 列表式生成）
  const starters = sentences
    .map((s) => tokenizeWords(s)[0])
    .filter(Boolean);
  const uniqueStarterRatio =
    starters.length > 0 ? new Set(starters).size / starters.length : 1;

  // 6. 综合计算自然度得分 (0-100，越高越接近自然人类写作)
  let naturalnessScore = 72;
  const suggestions = [];

  if (sentenceCount >= 3 && burstiness < 0.35) {
    naturalnessScore -= 18;
    suggestions.push(
      'Sentence lengths are overly uniform (low burstiness). Mix short punchy sentences (5–8 words) with longer explanatory ones.'
    );
  } else if (burstiness >= 0.45) {
    naturalnessScore += 8;
  }

  if (matchedCliches.length > 0) {
    naturalnessScore -= Math.min(30, matchedCliches.length * 8);
    suggestions.push(
      `Remove or replace common AI cliché phrases: ${matchedCliches.map((c) => `"${c}"`).join(', ')}.`
    );
  }

  if (wordCount >= 40 && lexicalDiversity < 0.48) {
    naturalnessScore -= 10;
    suggestions.push(
      'Vocabulary repetition is high. Replace repeated verbs and adjectives with concrete, domain-specific terms.'
    );
  }

  if (starters.length >= 4 && uniqueStarterRatio < 0.65) {
    naturalnessScore -= 8;
    suggestions.push(
      'Multiple sentences start with the same word. Vary sentence openings to sound more conversational.'
    );
  }

  if (avgSentenceLength > 26) {
    naturalnessScore -= 6;
    suggestions.push(
      'Average sentence length is high (>26 words). Split dense clauses into crisp, direct statements.'
    );
  }

  if (suggestions.length === 0) {
    suggestions.push('Text rhythm and vocabulary already look natural. Minor stylistic polish is optional.');
  }

  naturalnessScore = Math.max(5, Math.min(98, Math.round(naturalnessScore)));

  const riskLevel =
    naturalnessScore >= 75 ? 'low' : naturalnessScore >= 50 ? 'medium' : 'high';

  return {
    naturalnessScore,
    aiPatternRisk: riskLevel,
    metrics: {
      wordCount,
      sentenceCount,
      avgSentenceLength: Number(avgSentenceLength.toFixed(1)),
      burstiness: Number(burstiness.toFixed(2)),
      lexicalDiversity: Number(lexicalDiversity.toFixed(2)),
      uniqueStarterRatio: Number(uniqueStarterRatio.toFixed(2)),
      fleschReadingEase,
    },
    matchedCliches,
    suggestions,
    onlineHumanizerUrl: 'https://texthuman.org/',
  };
}

export function buildHumanizePrompt(text, tone = 'natural', audience = 'general') {
  const analysis = analyzeTextNaturalness(text);
  const bulletHints = (analysis.suggestions || []).map((s, i) => `${i + 1}. ${s}`).join('\n');

  const prompt = `Rewrite the following text so it reads like authentic, human-written prose while preserving 100% of the factual meaning.

Target tone: ${tone}
Target audience: ${audience}

Specific issues detected to fix:
${bulletHints}

Rules:
- Vary sentence lengths naturally (mix short direct sentences with medium ones).
- Eliminate robotic transitions ("Moreover", "Furthermore", "In today's fast-paced world", etc.).
- Prefer concrete verbs and active voice over abstract filler.
- Keep the original language and key facts intact.

Original text:
"""
${String(text || '').trim()}
"""`;

  return {
    prompt,
    analysis,
    onlineHumanizerUrl: 'https://texthuman.org/',
  };
}
