import {
  PROMPT_PRIVACY,
  PROMPT_VERIFICATION,
  type PromptCategory,
  type PromptCategoryId,
  type PromptEntry,
} from "@/lib/prompts/types";

export const PROMPT_CATEGORIES: readonly PromptCategory[] = [
  {
    id: "jobs",
    title: "Jobs & Career",
    description: "Resumes, cover letters and networking notes from facts you supply.",
    tint: "bg-violet-50",
  },
  {
    id: "images",
    title: "Images & Visual Design",
    description: "Instructions for original illustrations, edits, social graphics and thumbnails.",
    tint: "bg-sky-50",
  },
  {
    id: "documents",
    title: "Documents & PDFs",
    description: "Draft, edit, summarize or organize text. These prompts do not create a PDF file.",
    tint: "bg-amber-50",
  },
  {
    id: "writing",
    title: "Writing & Communication",
    description: "Emails, replies and rewrites you can personalize before sending.",
    tint: "bg-emerald-50",
  },
  {
    id: "learning",
    title: "Learning & Research",
    description: "Explanations, study plans, and practice questions, with claims left for you to check.",
    tint: "bg-rose-50",
  },
];

const networkingCareerRules = `Constraints:
- Use only facts, employers, dates, qualifications, metrics and achievements that appear in what I paste.
- Do not invent employers, qualifications, dates, metrics, or achievements.
- If a needed detail is missing, write [NEEDS YOUR FACT] instead of guessing.
- Do not claim this will pass an applicant tracking system, get an interview or get a job.`;

const careerRules = networkingCareerRules.replace(
  "metrics, or achievements",
  "metrics or achievements",
);

const JOBS_PRIVACY =
  "Remove sensitive personal, account, health or employer information before you paste anything into an external AI assistant.";

const OUTLINE_PRIVACY =
  "Remove sensitive personal, account, health or employer information before you paste anything into an AI assistant.";

const SCOPED_PRIVACY_PATHS = new Set([
  "images/original-illustration",
  "images/edit-one-change",
  "images/social-graphic",
  "images/thumbnail-layout",
  "documents/summarize-source",
  "documents/notes-into-sections",
  "documents/edit-a-draft",
  "writing/professional-email",
  "writing/rewrite-for-tone",
  "writing/shorten-a-message",
  "writing/reply-to-a-message",
  "learning/explain-a-concept",
  "learning/study-plan",
  "learning/practice-questions",
  "learning/compare-and-verify",
]);

function entry(prompt: Omit<PromptEntry, "privacy" | "verification">): PromptEntry {
  const path = `${prompt.categoryId}/${prompt.slug}`;
  const privacy =
    path === "documents/outline-from-source"
      ? OUTLINE_PRIVACY
      : prompt.categoryId === "jobs" || SCOPED_PRIVACY_PATHS.has(path)
        ? JOBS_PRIVACY
        : PROMPT_PRIVACY;
  return {
    ...prompt,
    privacy,
    verification: PROMPT_VERIFICATION,
  };
}

export const PROMPTS: readonly PromptEntry[] = [
  entry({
    id: "jobs-resume-clarity",
    slug: "resume-clarity",
    categoryId: "jobs",
    subcategory: "Resume",
    title: "Review a resume for clarity",
    purpose: "Ask for clearer wording while keeping every fact already in the resume.",
    placeholders: ["[JOB TITLE]", "[RESUME CONTENT]"],
    output: "text",
    prompt: `Task: Review this resume and suggest clearer wording.

Context:
- Target role: [JOB TITLE]
- Resume: [RESUME CONTENT]

${careerRules}

Tone: Direct and specific. Keep my voice.

Output:
- The five most useful edits, each with the original phrase and a revised phrase.
- A short note on anything that is unclear because a fact is missing.
- Do not rewrite the whole resume.`,
  }),
  entry({
    id: "jobs-resume-tailor",
    slug: "tailor-resume-to-job",
    categoryId: "jobs",
    subcategory: "Resume",
    title: "Tailor a resume to one job",
    purpose: "Compare a resume with one job description and suggest edits that stay inside the experience you already have.",
    placeholders: ["[JOB TITLE]", "[JOB DESCRIPTION]", "[RESUME CONTENT]"],
    output: "text",
    prompt: `Task: Compare my resume with one job description and show where my existing experience already matches it.

Context:
- Target role: [JOB TITLE]
- Job description: [JOB DESCRIPTION]
- Resume: [RESUME CONTENT]

${careerRules}
- You may reuse words from the job description only when they truthfully describe something already in the resume.

Tone: Practical and concise.

Output:
- A list of requirements the resume already supports, with the supporting line quoted from the resume.
- Up to five revised bullets that make an existing fact easier to see.
- Requirements the resume does not support, marked as gaps rather than filled in.`,
  }),
  entry({
    id: "jobs-cover-letter",
    slug: "cover-letter-from-facts",
    categoryId: "jobs",
    subcategory: "Cover letters",
    title: "Draft a cover letter from your facts",
    purpose: "Turn the role and a few points you choose into a letter you can edit before sending.",
    placeholders: ["[JOB TITLE]", "[COMPANY]", "[JOB DESCRIPTION]", "[POINTS TO INCLUDE]"],
    output: "text",
    prompt: `Task: Draft a cover letter from the points I provide.

Context:
- Role: [JOB TITLE] at [COMPANY]
- Job description: [JOB DESCRIPTION]
- Points I want included and only these points: [POINTS TO INCLUDE]

${careerRules}
- Do not add a story, skill or result that is not in my points.

Tone: Warm, specific and professional. About 250 words.

Output:
- One letter I can edit.
- A short list of sentences that depend on a missing fact, each marked [NEEDS YOUR FACT].`,
  }),
  entry({
    id: "jobs-networking",
    slug: "networking-message",
    categoryId: "jobs",
    subcategory: "Networking",
    title: "Draft a short networking message",
    purpose: "Write a concise note for email or a professional network using only the reason and context you provide.",
    placeholders: ["[RECIPIENT ROLE]", "[SHARED CONTEXT]", "[ASK]"],
    output: "text",
    prompt: `Task: Draft a short networking message.

Context:
- Who I am writing to: [RECIPIENT ROLE]
- How I know them or why I am writing: [SHARED CONTEXT]
- The single ask: [ASK]

${networkingCareerRules}
- Keep the message under 120 words.
- Do not imply we have a relationship I did not describe.

Tone: Polite, specific and easy to answer.

Output:
- A subject line, if this is an email.
- The message.
- One optional shorter version.`,
  }),
  entry({
    id: "images-illustration",
    slug: "original-illustration",
    categoryId: "images",
    subcategory: "Create",
    title: "Describe an original illustration",
    purpose: "Write a clear image request for an original scene, without copying a brand or a real person.",
    placeholders: ["[IMAGE SUBJECT]", "[SETTING]", "[STYLE]"],
    output: "image-instructions",
    prompt: `Task: Create an original illustration.

Context:
- Subject: [IMAGE SUBJECT]
- Setting: [SETTING]
- Style: [STYLE]

Constraints:
- Invent an original scene. Do not copy a specific brand, logo, poster or existing artwork.
- Do not depict a real person unless I explicitly provide permission and a reference. If I do not, use a generic person.
- No extra text in the image unless I put the exact words in [IMAGE SUBJECT].

Tone: Plain and visual.

Output: One image that shows the subject, setting and style above. If something I asked for conflicts, keep the subject and drop the extra decoration.`,
  }),
  entry({
    id: "images-edit",
    slug: "edit-one-change",
    categoryId: "images",
    subcategory: "Edit",
    title: "Change one part of an image",
    purpose: "Ask for a single edit and tell the assistant to leave the rest of the image alone.",
    placeholders: ["[WHAT TO CHANGE]", "[WHAT MUST STAY]"],
    output: "image-instructions",
    prompt: `Task: Edit the image I provide.

Context:
- Change only this: [WHAT TO CHANGE]
- Keep everything else the same, especially: [WHAT MUST STAY]

Constraints:
- Change only the named part. Do not redesign the layout, crop or color unless that is the named change.
- Do not add a brand, logo or watermark.
- Do not turn a generic figure into a real person’s likeness.

Tone: Precise.

Output: The edited image, plus one sentence saying what you changed.`,
  }),
  entry({
    id: "images-social",
    slug: "social-graphic",
    categoryId: "images",
    subcategory: "Social and ads",
    title: "Plan a social or ad graphic",
    purpose: "Describe a simple graphic for a post or ad, with the headline you supply and no borrowed brand style.",
    placeholders: ["[OFFER]", "[HEADLINE]", "[AUDIENCE]"],
    output: "image-instructions",
    prompt: `Task: Create a simple social or ad graphic.

Context:
- Offer or topic: [OFFER]
- Exact headline text: "[HEADLINE]"
- Audience: [AUDIENCE]

Constraints:
- Use only the headline text I wrote. Do not add slogans.
- Use an original layout. Do not imitate a named brand, app or campaign.
- Leave clear space around the headline so it stays readable.
- No photos of real people.

Tone: Clean and calm.

Output: One square graphic and a one-sentence description of the layout.`,
  }),
  entry({
    id: "images-thumbnail",
    slug: "thumbnail-layout",
    categoryId: "images",
    subcategory: "Thumbnails",
    title: "Plan a thumbnail",
    purpose: "Ask for a small preview image with a short label and a composition that still reads at a small size.",
    placeholders: ["[TOPIC]", "[SHORT LABEL]"],
    output: "image-instructions",
    prompt: `Task: Create a thumbnail that is still readable when small.

Context:
- Topic: [TOPIC]
- Exact label: "[SHORT LABEL]"

Constraints:
- Use at most four words of text and only the label above.
- Prefer one main shape and a plain background.
- Do not copy a channel’s existing thumbnail, logo or host.
- Do not depict a real person.

Tone: Bold and simple.

Output: One thumbnail image.`,
  }),
  entry({
    id: "documents-summarize",
    slug: "summarize-source",
    categoryId: "documents",
    subcategory: "Summarize",
    title: "Summarize source text",
    purpose: "Condense text you paste into a short summary without adding facts that were not in the source.",
    placeholders: ["[SOURCE TEXT]", "[READER]"],
    output: "text",
    prompt: `Task: Summarize the source text for the reader I name.

Context:
- Reader: [READER]
- Source text: [SOURCE TEXT]

Constraints:
- Use only claims that appear in the source.
- Do not add examples, numbers or citations that are not in the source.
- If the source is ambiguous, say so instead of choosing an interpretation.
- This is a text summary. Do not describe it as a PDF or a finished file.

Tone: Neutral and short.

Output:
- Five bullets of the main points.
- One sentence on anything the source leaves unclear.`,
  }),
  entry({
    id: "documents-notes",
    slug: "notes-into-sections",
    categoryId: "documents",
    subcategory: "Organize",
    title: "Turn notes into sections",
    purpose: "Group rough notes under headings so you can paste the text into your own document.",
    placeholders: ["[NOTES]", "[DOCUMENT GOAL]"],
    output: "text",
    prompt: `Task: Organize these notes into sections I can paste into a document.

Context:
- What the document is for: [DOCUMENT GOAL]
- Notes: [NOTES]

Constraints:
- Do not add facts that are not in the notes.
- Keep my terms. Do not replace them with more formal words unless the note is unclear.
- Mark leftover fragments that do not fit a section.
- Produce text only. Do not claim to have created a PDF or other file.

Tone: Orderly and plain.

Output: Headings, the notes grouped under them and a short list of leftovers.`,
  }),
  entry({
    id: "documents-edit",
    slug: "edit-a-draft",
    categoryId: "documents",
    subcategory: "Edit",
    title: "Edit a draft for clarity",
    purpose: "Ask for a clearer version of a draft you already wrote, without new claims.",
    placeholders: ["[DRAFT]", "[AUDIENCE]"],
    output: "text",
    prompt: `Task: Edit this draft so it is easier to read.

Context:
- Audience: [AUDIENCE]
- Draft: [DRAFT]

Constraints:
- Do not add facts, examples or promises that are not in the draft.
- Keep the same meaning and roughly the same length.
- Show the edited text, not a file.
- Do not describe the result as a finished PDF.

Tone: Clear and respectful of the original wording.

Output: The edited text, then up to five notes explaining the larger changes.`,
  }),
  entry({
    id: "documents-outline",
    slug: "outline-from-source",
    categoryId: "documents",
    subcategory: "Organize",
    title: "Make an outline from source material",
    purpose: "Turn source material into an outline you can expand yourself.",
    placeholders: ["[SOURCE TEXT]", "[OUTLINE PURPOSE]"],
    output: "text",
    prompt: `Task: Turn this source material into an outline.

Context:
- Purpose of the outline: [OUTLINE PURPOSE]
- Source: [SOURCE TEXT]

Constraints:
- Every outline point must come from the source.
- Do not write the full document.
- Do not invent sources, quotations or statistics.
- The outline is text. It is not a downloadable PDF.

Tone: Structured and brief.

Output: A nested outline with short labels, plus a list of questions the source does not answer.`,
  }),
  entry({
    id: "writing-email",
    slug: "professional-email",
    categoryId: "writing",
    subcategory: "Emails",
    title: "Draft a professional email",
    purpose: "Draft an email from the recipient, the point, and the ask you provide.",
    placeholders: ["[RECIPIENT]", "[PURPOSE]", "[ASK]"],
    output: "text",
    prompt: `Task: Draft a professional email.

Context:
- Recipient: [RECIPIENT]
- Why I am writing: [PURPOSE]
- What I am asking for: [ASK]

Constraints:
- Use only the details above.
- Keep it under 150 words.
- Do not add praise, history or deadlines I did not supply.
- If the ask is vague, leave a bracket like [YOUR SPECIFIC ASK] instead of inventing one.

Tone: Polite, direct and calm.

Output: A subject line and the email.`,
  }),
  entry({
    id: "writing-rewrite",
    slug: "rewrite-for-tone",
    categoryId: "writing",
    subcategory: "Rewriting",
    title: "Rewrite for a clearer tone",
    purpose: "Restate a message in a tone you choose without changing the request.",
    placeholders: ["[MESSAGE]", "[TONE]"],
    output: "text",
    prompt: `Task: Rewrite this message in the tone I name.

Context:
- Desired tone: [TONE]
- Message: [MESSAGE]

Constraints:
- Keep the same request and the same facts.
- Do not add apologies, promises or details that are not in the message.
- If a sentence is ambiguous, give two options instead of guessing.

Tone: Follow [TONE]. Stay professional if [TONE] is unclear.

Output: One rewritten message and if needed, a second option for any ambiguous sentence.`,
  }),
  entry({
    id: "writing-shorten",
    slug: "shorten-a-message",
    categoryId: "writing",
    subcategory: "Rewriting",
    title: "Shorten a message",
    purpose: "Cut a message down while keeping the decision or request intact.",
    placeholders: ["[MESSAGE]", "[WORD LIMIT]"],
    output: "text",
    prompt: `Task: Shorten this message.

Context:
- Word limit: [WORD LIMIT]
- Message: [MESSAGE]

Constraints:
- Stay within the word limit.
- Keep the request, the deadline if one is stated and any names that are already in the message.
- Do not add new reasons or soften a clear no into a maybe.

Tone: Plain and respectful.

Output: The short version only.`,
  }),
  entry({
    id: "writing-reply",
    slug: "reply-to-a-message",
    categoryId: "writing",
    subcategory: "Messages",
    title: "Draft a reply",
    purpose: "Answer a message you paste, using the decision you have already made.",
    placeholders: ["[MESSAGE RECEIVED]", "[MY DECISION]"],
    output: "text",
    prompt: `Task: Draft a reply to the message I received.

Context:
- Message I received: [MESSAGE RECEIVED]
- Decision or answer I want to give: [MY DECISION]

Constraints:
- Answer the questions in the message that my decision covers.
- Do not agree to anything I did not put in [MY DECISION].
- Do not invent dates, prices or next steps.

Tone: Calm and specific.

Output: The reply, then a list of questions from the original message that I still need to answer.`,
  }),
  entry({
    id: "learning-explain",
    slug: "explain-a-concept",
    categoryId: "learning",
    subcategory: "Explanations",
    title: "Explain a concept",
    purpose: "Ask for a plain explanation at a level you choose, with uncertain points marked.",
    placeholders: ["[CONCEPT]", "[LEVEL]"],
    output: "text",
    prompt: `Task: Explain this concept.

Context:
- Concept: [CONCEPT]
- My level: [LEVEL]

Constraints:
- Use everyday language before technical terms.
- If a point is debated or you are unsure, say "check this" instead of stating it as fact.
- Do not invent citations, page numbers or quotations.
- One example is enough.

Tone: Patient and concrete.

Output: A short explanation, one example and a list of anything I should verify.`,
  }),
  entry({
    id: "learning-plan",
    slug: "study-plan",
    categoryId: "learning",
    subcategory: "Study plans",
    title: "Make a study plan",
    purpose: "Build a schedule from the time and materials you actually have.",
    placeholders: ["[SUBJECT]", "[DEADLINE]", "[HOURS PER WEEK]", "[MATERIALS]"],
    output: "text",
    prompt: `Task: Make a study plan from the time and materials I have.

Context:
- Subject: [SUBJECT]
- Deadline: [DEADLINE]
- Hours I can study each week: [HOURS PER WEEK]
- Materials I already have: [MATERIALS]

Constraints:
- Do not assign more hours than I listed.
- Use only the materials I named. Do not invent textbooks, courses or links.
- Leave a rest day if the hours allow it.
- Mark any week that cannot cover the subject in the time I gave.

Tone: Encouraging and realistic.

Output: A week-by-week plan and a note about what does not fit.`,
  }),
  entry({
    id: "learning-practice",
    slug: "practice-questions",
    categoryId: "learning",
    subcategory: "Practice",
    title: "Write practice questions",
    purpose: "Get a few questions and answers from a topic you name, with a reminder to check the answers.",
    placeholders: ["[TOPIC]", "[QUESTION COUNT]"],
    output: "text",
    prompt: `Task: Write practice questions on this topic.

Context:
- Topic: [TOPIC]
- Number of questions: [QUESTION COUNT]

Constraints:
- Stay on the topic. Do not drift into advice about my life or job.
- After each answer, add "Check this answer" so I do not treat it as settled.
- Do not invent a source for the answer.
- If the topic is too broad for the number of questions, say what you left out.

Tone: Clear, like a tutor.

Output: Numbered questions, a short answer for each and the check note.`,
  }),
  entry({
    id: "learning-compare",
    slug: "compare-and-verify",
    categoryId: "learning",
    subcategory: "Research support",
    title: "Compare two ideas and flag what to check",
    purpose: "See the difference between two ideas you name, with a list of claims you should verify yourself.",
    placeholders: ["[IDEA A]", "[IDEA B]", "[QUESTION]"],
    output: "text",
    prompt: `Task: Compare two ideas and show what I should verify.

Context:
- First idea: [IDEA A]
- Second idea: [IDEA B]
- Question I am trying to answer: [QUESTION]

Constraints:
- Separate description from judgment.
- Do not invent studies, statistics or quotations.
- When a difference depends on a fact I should look up, put it in the verify list instead of asserting it.
- Do not tell me which idea is the winner.

Tone: Even and careful.

Output:
- A short description of each idea.
- The main differences.
- A verified list of claims I should check in a source I trust.`,
  }),
];

const categoryById = new Map(PROMPT_CATEGORIES.map((category) => [category.id, category]));

export function listPromptCategories(): readonly PromptCategory[] {
  return PROMPT_CATEGORIES;
}

export function getPromptCategory(id: string): PromptCategory | null {
  return categoryById.get(id as PromptCategoryId) ?? null;
}

export function listPrompts(): readonly PromptEntry[] {
  return PROMPTS;
}

export function promptsInCategory(categoryId: string): PromptEntry[] {
  return PROMPTS.filter((prompt) => prompt.categoryId === categoryId);
}

export function getPrompt(categoryId: string, slug: string): PromptEntry | null {
  return PROMPTS.find((prompt) => prompt.categoryId === categoryId && prompt.slug === slug) ?? null;
}

export function promptPath(prompt: Pick<PromptEntry, "categoryId" | "slug">): string {
  return `/prompts/${prompt.categoryId}/${prompt.slug}`;
}

export function outputGuidance(prompt: PromptEntry): string {
  if (prompt.output === "image-instructions") {
    return "This prompt asks an assistant for an image or an edit. This page does not upload a picture or create the file.";
  }
  if (prompt.categoryId === "documents") {
    return "This prompt drafts or organizes text. Pasting it into an assistant does not create a downloadable PDF.";
  }
  return "This prompt asks for text you can review and edit.";
}
