import { NextRequest, NextResponse } from 'next/server'

const HEALTH_PROFILES: Record<string, { claims: string[]; avoidClaims: string[] }> = {
  'Cashew': {
    claims: ['Rich in Healthy Fats', 'Good Source of Copper', 'Good Source of Magnesium', 'Heart Healthy', 'High in Zinc', 'Boosts Immunity', 'Iron Rich'],
    avoidClaims: ['High Protein', 'Protein Rich', 'Calcium Rich'],
  },
  'Almond': {
    claims: ['Rich in Vitamin E', 'High in Healthy Fats', 'Good for Skin & Hair', 'Heart Healthy', 'Rich in Calcium', 'Rich in Magnesium', 'High Fibre'],
    avoidClaims: ['Protein Rich'],
  },
  'Raisins': {
    claims: ['Rich in Iron', 'Natural Energy Booster', 'High in Antioxidants', 'Good Source of Fibre', 'No Added Sugar', 'Natural Sweetness'],
    avoidClaims: ['Protein Rich', 'High Protein'],
  },
  'Pistachio': {
    claims: ['High in Protein', 'Rich in Antioxidants', 'Heart Healthy', 'Good Source of Potassium', 'Weight Management', 'Rich in B6'],
    avoidClaims: [],
  },
  'Anjeer': {
    claims: ['Rich in Calcium', 'Rich in Iron', 'High in Fibre', 'Good for Digestion', 'Natural Laxative', 'Bone Health'],
    avoidClaims: ['Protein Rich'],
  },
  'Walnuts': {
    claims: ['Rich in Omega-3 Fatty Acids', 'Brain Health', 'Heart Healthy', 'High in Antioxidants', 'Anti-inflammatory', 'Rich in Calcium'],
    avoidClaims: ['Protein Rich'],
  },
  'Dried Dates': {
    claims: ['Natural Energy Booster', 'Rich in Iron', 'Rich in Potassium', 'High in Fibre', 'Good for Digestion', 'Natural Sweetener', 'Bone Health'],
    avoidClaims: [],
  },
  'Dried Apricots': {
    claims: ['Rich in Vitamin A', 'Rich in Iron', 'Good for Eyes & Skin', 'High in Fibre', 'Antioxidant Rich', 'Natural Energy'],
    avoidClaims: ['Protein Rich'],
  },
  'Makhana': {
    claims: ['High in Protein', 'Rich in Calcium', 'Rich in Magnesium', 'Low Calorie', 'Gluten Free', 'Weight Loss Friendly', 'Diabetic Friendly', 'Kids Snack'],
    avoidClaims: [],
  },
}

function countCharacters(text: string): number {
  return text.length
}

function validateHealthClaims(product: string, text: string): { isValid: boolean; violations: string[] } {
  const profile = HEALTH_PROFILES[product]
  if (!profile) return { isValid: true, violations: [] }

  const violations: string[] = []
  const lowerText = text.toLowerCase()

  for (const avoided of profile.avoidClaims) {
    if (lowerText.includes(avoided.toLowerCase())) {
      violations.push(`Health violation: "${avoided}" not allowed for ${product}`)
    }
  }

  return { isValid: violations.length === 0, violations }
}

interface ListingOutput {
  title: string
  titleCharCount: number
  bulletPoints: string[]
  description: string
  keywords: string[]
  analysis: string
  tips: string
}

function validateHealthOnly(output: ListingOutput, product: string): { isValid: boolean; allIssues: string[] } {
  const allIssues: string[] = []

  const titleHealth = validateHealthClaims(product, output.title)
  if (!titleHealth.isValid) allIssues.push(...titleHealth.violations)

  const bulletHealth = output.bulletPoints
    .map((bullet, idx) => ({ idx, ...validateHealthClaims(product, bullet) }))
    .filter(v => !v.isValid)

  if (bulletHealth.length > 0) {
    bulletHealth.forEach(v => {
      allIssues.push(`Bullet ${v.idx + 1}: ${v.violations.join('; ')}`)
    })
  }

  return {
    isValid: allIssues.length === 0,
    allIssues,
  }
}

const MAX_RETRIES = 3

export async function POST(req: NextRequest) {
  try {
    const {
      product,
      weightG,
      brand,
      hindiName,
      competitorTitles,
    } = await req.json()

    const brandName = brand || 'Pooja'

    // Extract patterns from real competitor titles
    const extractPatterns = (titles: string[]): string => {
      if (!titles || titles.length === 0) return ''

      const patterns = {
        hasWeight: titles.some(t => t.includes(`${weightG}g`)),
        hasHindi: titles.some(t => t.includes(hindiName)),
        avgLength: Math.round(titles.reduce((sum, t) => sum + t.length, 0) / titles.length),
        hasPipes: titles.some(t => t.includes('|')),
        hasHyphens: titles.some(t => t.includes('-')),
      }

      return `
REAL PATTERNS FROM ${titles.length} AMAZON TITLES:
- Weight included in title: ${patterns.hasWeight ? 'YES' : 'NO'}
- Hindi name used: ${patterns.hasHindi ? 'YES' : 'NO'}
- Average title length: ${patterns.avgLength} characters
- Use of pipes (|) as separator: ${patterns.hasPipes ? 'YES' : 'NO'}
- Use of hyphens (-) as separator: ${patterns.hasHyphens ? 'YES' : 'NO'}`
    }

    const buildPrompt = (attemptNumber: number) => {
      const competitorSection = competitorTitles && competitorTitles.length > 0
        ? `REAL COMPETITOR TITLES FROM AMAZON (these are actual bestselling listings):
${competitorTitles.slice(0, 20).map((t: string, i: number) => `${i + 1}. ${t}`).join('\n')}

${extractPatterns(competitorTitles)}`
        : 'No competitor data available'

      const retryMsg = attemptNumber > 1 
        ? `\n\nATTEMPT ${attemptNumber}: Generate your best version based on the competitor patterns above.`
        : ''

      return `You are an Amazon India listing expert. Your job is to ANALYZE what real sellers are doing and match their approach.

PRODUCT INFO:
- Product: ${product}
- Hindi Name: ${hindiName || 'N/A'}
- Weight: ${weightG}g
- Brand: ${brandName}

${competitorSection}

YOUR TASK:
1. Study the real competitor titles above carefully
2. Extract the patterns (structure, keywords, length, formatting)
3. Generate a title following the EXACT patterns you see in real Amazon listings
4. Use keywords and phrases that actually appear in competitor titles
5. Match the title structure and length of top sellers
6. DO NOT make up specs or features - only use what's in the competitor titles

HEALTH CLAIMS - ALLOWED FOR ${product.toUpperCase()}:
${HEALTH_PROFILES[product]?.claims?.slice(0, 5).join(', ') || 'N/A'}

NEVER USE:
${HEALTH_PROFILES[product]?.avoidClaims?.join(', ') || 'None'}

REQUIREMENTS:
- Title: Copy the structure and length pattern from competitors
- Bullet points: Exactly 5 (start each with CAPS phrase)
- Keywords: Extract from competitor titles (use their keywords)
- Description: Match competitor style (2-3 sentences)
- Analysis: What patterns you found in real titles
- Tips: How your title matches what's working on Amazon

RESPOND WITH ONLY THIS JSON:
{
  "title": "Generate based on real competitor patterns",
  "bulletPoints": ["BENEFIT 1:", "BENEFIT 2:", "BENEFIT 3:", "BENEFIT 4:", "BENEFIT 5:"],
  "description": "2-3 sentences",
  "keywords": ["Extract from competitor titles", "keyword2", "keyword3"],
  "analysis": "Patterns you observed in the real competitor titles",
  "tips": "How your title matches what's working on Amazon"
}${retryMsg}`
    }

    let result: ListingOutput | null = null
    const attemptErrors: string[] = []

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const prompt = buildPrompt(attempt)

        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            temperature: 0.3,
            max_tokens: 2500,
            messages: [{ role: 'user', content: prompt }],
          }),
        })

        const data = await res.json()
        if (data.error) {
          attemptErrors.push(`Attempt ${attempt}: API error - ${data.error.message}`)
          continue
        }

        const raw = data.choices?.[0]?.message?.content || ''
        let clean = raw.trim().replace(/```json\s*/g, '').replace(/```\s*/g, '')
        
        const jsonMatch = clean.match(/\{[\s\S]*\}/)
        if (jsonMatch) clean = jsonMatch[0]

        const parsed = JSON.parse(clean)
        parsed.titleCharCount = countCharacters(parsed.title)

        const validation = validateHealthOnly(parsed, product)

        if (validation.isValid) {
          result = parsed
          break
        } else {
          attemptErrors.push(`Attempt ${attempt}: ${validation.allIssues.join('; ')}`)
          continue
        }
      } catch (parseError) {
        attemptErrors.push(`Attempt ${attempt}: JSON parse error - ${String(parseError)}`)
        continue
      }
    }

    if (result) {
      return NextResponse.json({
        success: true,
        ...result,
        metrics: {
          titleLength: result.titleCharCount,
          keywordCount: result.keywords?.length || 0,
          bulletCount: result.bulletPoints?.length || 0,
        },
        competitorAnalysis: {
          titlesAnalyzed: competitorTitles?.length || 0,
          source: 'Real Amazon.in titles from scraper',
        },
        generatedAt: new Date().toISOString(),
      })
    } else {
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to generate valid listing',
          attemptErrors,
          guidance: [
            'Generated based on real competitor titles from scraper',
            'Only health claim violations cause failures',
            'Try different product to test',
          ],
        },
        { status: 400 }
      )
    }
  } catch (err) {
    console.error('Error:', err)
    return NextResponse.json(
      { success: false, error: String(err) },
      { status: 500 }
    )
  }
}