import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  try {
    const { images } = await req.json()

    const imageParts = images.map((img: { base64: string; mediaType: string; label: string }) => ({
      type:      'image_url',
      image_url: { url: `data:${img.mediaType};base64,${img.base64}` },
    }))

    const imageLabels = images.map((img: { label: string }) => img.label).join(' and ')

    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model:       'meta-llama/llama-4-scout-17b-16e-instruct',
        max_tokens:  4096,
        temperature: 0.3,
        messages: [{
          role: 'user',
          content: [
            ...imageParts,
            {
              type: 'text',
              text: `You are an Amazon India listing specialist for dry fruits and grocery products.

I am giving you ${images.length === 2 ? 'TWO images — the FRONT and BACK of the same packet' : 'ONE image of a product packet'}.
Images provided: ${imageLabels}.

STEP 1 — READ from the packet images (extract exactly what is printed, combine info from both sides):
- Brand name (exactly as printed)
- Product name in English AND Hindi name if known (e.g. Raisins = Kishmish, Almonds = Badam, Cashew = Kaju)
- Net weight with unit
- MRP (number only, no symbols)
- FSSAI license number
- Ingredients / contents
- Certifications visible (FSSAI, Organic, ISO, AGMARK, Non-GMO, India flag etc.)
- Best before / shelf life
- Country of origin (look for India flag or text)
- Manufacturer name, address and customer care number if printed
- Storage instructions
- Nutritional information if printed (per 100g — include units like kcal, g, mg)
- Allergen info

STEP 2 — GENERATE intelligently to fill in fields missing from the packet:
- Category: exact Amazon India grocery path — "Grocery & Gourmet Foods > Dried Fruits, Nuts & Seeds > Dried Fruits > [specific type]"
- Nutritional info per 100g with proper units (kcal for energy, g for macros) — use standard values for this dry fruit if not on packet
- Allergen info: standard allergen statement for this product
- Storage instructions if not on packet
- Country of origin: default India if not visible, look for India flag on packet

CRITICAL FORMATTING RULES:
- No markdown anywhere in the response — no **, no *, no #
- All values must be plain text strings
- Nutritional values must include units e.g. "299 kcal" not just "299"

Respond ONLY in this exact JSON format, no markdown, no extra text outside the JSON:
{
  "extracted": {
    "brand": "",
    "productName": "",
    "hindiName": "",
    "weight": "",
    "mrp": "",
    "fssai": "",
    "customerCare": "",
    "ingredients": "",
    "certifications": [],
    "bestBefore": "",
    "countryOfOrigin": "",
    "manufacturer": "",
    "storageInstructions": "",
    "allergenInfo": "",
    "nutritionalInfo": {
      "energy": "",
      "protein": "",
      "carbohydrates": "",
      "fat": "",
      "fibre": ""
    }
  },
  "generated": {
    "category": "",
    "storageInstructions": "",
    "allergenInfo": "",
    "nutritionalInfo": {
      "energy": "",
      "protein": "",
      "carbohydrates": "",
      "fat": "",
      "fibre": ""
    },
    "countryOfOrigin": ""
  },
  "readinessScore": 0,
  "missingFields": []
}

For readinessScore: give 0-100 based on how complete this listing is for Amazon India.
For missingFields: list fields that were not on the packet and could not be generated confidently.`
            },
          ],
        }],
      }),
    })

    const data = await res.json()
    console.log('Groq status:', res.status)

    if (data.error) {
      return NextResponse.json({ error: data.error.message }, { status: 500 })
    }

    const raw    = data.choices?.[0]?.message?.content || ''
    const clean  = raw.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim()
    const parsed = JSON.parse(clean)

    return NextResponse.json(parsed)
  } catch (err) {
    console.error('read-packet error:', err)
    return NextResponse.json({ error: 'Failed to read packet image' }, { status: 500 })
  }
}