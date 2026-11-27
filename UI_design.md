# BatiMatch AI
## UI/UX Design and Interface Specification

**Product:** AI-Powered Construction Procurement Platform  
**Design direction:** Professional, modern, minimal, construction-focused  
**Languages:** French UI first for MVP; AI input supports French and Moroccan Arabic (Darija); full Arabic RTL UI post-MVP  
**Primary interfaces:** Public Website, AI Procurement Workspace (plus minimal `/app/rfqs` & `/app/rfqs/:id`), Supplier Dashboard, Admin Dashboard
**Insperation:** Project ui/ux design: https://www.jobzyn.com/fr
AI Chat ui: This template https://vercel.com/templates/next.js/morphic-ai-answer-engine-generative-ui
---

# 1. Design Vision

BatiMatch AI should look like a professional construction technology platform, not a generic AI chatbot or a traditional construction directory.

The interface should communicate three things:

1. **Trust:** Users must feel comfortable relying on the platform to find suppliers and request quotations.
2. **Simplicity:** Users should be able to describe their construction needs without learning complicated procurement software.
3. **Intelligence:** AI should feel naturally integrated into the experience, helping users make decisions rather than simply answering questions.

## Visual Inspiration

The homepage takes inspiration from Jobzyn:
- Prominent hero section.
- Strong headline and call to action.
- Large central search or AI input.
- Supplier and company logos.
- Category sections.
- Testimonials and trust elements.

The AI workspace takes inspiration from Vercel Morphic:
- Dedicated conversational workspace.
- Minimal chat interface.
- Persistent conversation history.
- Structured AI responses.
- Contextual information panels.
- Rich results rather than plain text responses.

The design should combine these references into one consistent BatiMatch AI identity.

# 2. Brand Design System

## Color Palette

| Color | Hex | Usage |
|---|---|---|
| Deep Navy | #172B3A | Navigation, headings, text |
| Construction Orange | #E58A35 | Primary buttons, highlights |
| Off-white | #F7F7F4 | Page backgrounds |
| Concrete Grey | #E7E9E8 | Borders, separators, surfaces |
| White | #FFFFFF | Cards and content areas |
| Success Green | #26865B | Verified and completed states |
| Warning Amber | #D99A32 | Pending states |
| Error Red | #D9534F | Errors and rejected states |

Orange should be used selectively for important actions, not as the background color of every section.

## Typography

- Headings: Manrope or Inter.
- Body: Inter.
- Arabic: IBM Plex Sans Arabic or Noto Sans Arabic.
- Numbers and prices: tabular numerals.

## Components

- Rounded corners: 10–14px.
- Subtle borders.
- Minimal shadows.
- Consistent spacing.
- Clear hover and focus states.
- Readable typography.
- Accessible contrast.

Avoid excessive gradients, glowing AI effects, oversized decorative icons, and generic robot illustrations.

# 3. Global Navigation

## Public Navigation

The public website header should contain:

**Left:**
- BatiMatch AI logo.

**Center:**
- Home.
- Suppliers.
- Materials.
- How it works.

**Right:**
- Language selector: FR / AR.
- Sign in.
- Become a supplier.

The header should be sticky while scrolling.

## Application Navigation

The AI workspace should have its own navigation, separate from the public website.

The supplier workspace should have a dedicated dashboard sidebar.

# 4. Homepage — `/`

The homepage is the main acquisition and conversion page.

Its most important element is the AI search interface.

## Section 1 — Hero

**Headline:**

Trouvez les bons fournisseurs pour votre chantier.

**Subtitle:**

Décrivez votre projet et laissez notre assistant IA vous aider à identifier les matériaux et fournisseurs adaptés à vos besoins.

### Main AI Input

A large conversational input field containing:

"Décrivez les matériaux dont vous avez besoin..."

Placeholder example:

"Je construis une maison à Rabat et je cherche du ciment et du fer à béton avec livraison..."

Input features:
- Multiline text.
- Send button.
- Microphone icon only if voice input is implemented.
- Optional attachment icon when document upload is supported.

### Quick Prompt Suggestions

- Ciment et béton.
- Fer à béton.
- Sable et granulats.
- Fournisseurs à proximité.
- Comparer des fournisseurs.

### Main Actions

- Primary: Démarrer ma recherche.
- Secondary: Explorer les fournisseurs.

**Interaction:**

When a visitor submits a prompt:
1. Create a conversation.
2. Save the initial message.
3. Navigate to `/app/chat/:conversationId`.
4. Display the AI response in the dedicated chat workspace.

Do not embed the entire conversation interface inside the homepage.

## Section 2 — Trusted Suppliers

Display participating supplier logos.

Only show real suppliers who have joined the platform and authorized logo usage.

If there are not enough suppliers initially, use a benefits section instead.

## Section 3 — Material Categories

A grid of material categories:

- Ciment et béton.
- Fer à béton.
- Sable et granulats.
- Briques et blocs.
- Électricité.
- Plomberie.
- Isolation.
- Finitions.

Each category card should contain:
- Category illustration or photograph.
- Category name.
- Short description.
- Explore action.

## Section 4 — How It Works

Three steps:

**01 — Décrivez votre besoin**

Explain your project and the materials you need.

**02 — Découvrez les fournisseurs**

The platform identifies relevant suppliers based on your requirements.

**03 — Comparez les devis**

Request quotations and compare offers.

## Section 5 — Benefits

Four benefits:
- AI-powered supplier discovery.
- Relevant supplier matching.
- Multiple quotation requests.
- Transparent quotation comparison.

## Section 6 — Testimonials

Use real testimonials only.

Before obtaining genuine testimonials, replace this section with a clear explanation of the procurement process.

## Section 7 — Supplier CTA

Headline:

Développez votre activité avec BatiMatch AI.

Explain how suppliers can showcase their products and receive relevant quotation requests.

CTA: Devenir fournisseur.

## Section 8 — Footer

Include:
- About.
- Suppliers.
- Materials.
- How it works.
- Become a supplier.
- Contact.
- Terms and privacy.
- Social links.

# 5. Public Supplier Directory — `/suppliers`

The supplier directory should make it easy to discover construction businesses.

## Layout

Desktop:
- Header.
- Page title and search bar.
- Filters on the left.
- Supplier results on the right.

Mobile:
- Search bar.
- Filter button opening a drawer.
- Stacked supplier cards.

## Filters

- City or region.
- Material categories.
- Verified suppliers.
- Delivery available.
- Supplier type.

## Supplier Card

Each card should display:
- Logo or business image.
- Business name.
- Verified badge.
- Location.
- Main categories.
- Delivery coverage.
- Short description.
- Relevant product preview.
- View profile action.
- Request quotation action.

Do not show a match score unless the card is part of a requirement-based AI search.

# 6. Materials Catalogue — `/materials`

A searchable catalogue of construction products.

## Layout

- Page heading.
- Product search.
- Category filters.
- Location filter.
- Product grid.

## Product Card

Each product card should display:
- Product image.
- Name.
- Category.
- Main technical specifications.
- Unit.
- Supplier.
- Minimum order quantity.
- Price, if current and confirmed.

When price information is unavailable, display:

"Prix sur demande"

Product availability and stock must also be based on supplier-provided data.

# 7. Supplier Profile — `/suppliers/:slug`

The supplier profile should work as a professional business page.

## Header

- Business logo.
- Business name.
- Verification badge.
- Location.
- Main categories.
- Delivery information.
- Contact action.
- Request quotation CTA.

## Main Content

Tabs:
- Overview.
- Products.
- Delivery zones.
- Reviews.

## Contextual AI Assistant

A compact assistant can answer questions about the supplier's profile and catalogue.

For example:

"Est-ce que ce fournisseur propose du ciment CPJ 45 ?"

It must only use information available in the supplier's verified profile and catalogue.

# 8. Dedicated AI Procurement Workspace — `/app/chat/:conversationId`

This is the most important application interface.

The workspace is where visitors interact with the BatiMatch AI procurement agent.

It should be visually inspired by Morphic AI Answer Engine.

## Main Layout

The desktop workspace has three areas:

**A. Left Sidebar — Conversation Navigation**

**B. Center — AI Conversation**

**C. Right Sidebar — Procurement Context**

The three areas should feel like one coherent application.

## A. Left Sidebar

Suggested width: 250–280px.

Elements:

- BatiMatch AI logo.
- New search button.
- Conversation history.
- Saved searches.
- Projects shortcut.
- RFQs shortcut.
- Account menu.
- Settings.

Conversation history should be grouped by:
- Today.
- Yesterday.
- Previous 7 days.
- Older.

Each conversation item should support:
- Open.
- Rename.
- Archive.
- Delete.

The sidebar should be collapsible.

On mobile, it should become a slide-out drawer.

## B. Center Chat Area

This is the primary interaction space.

### Initial Empty State

When a user starts a new conversation, display:

**Headline:**

Que recherchez-vous pour votre chantier ?

**Subtitle:**

Décrivez votre besoin en matériaux, quantités et localisation. Notre assistant vous aidera à trouver les fournisseurs adaptés.

Suggested prompts:
- Je cherche 500 sacs de ciment à Casablanca.
- Trouve des fournisseurs de fer à béton à Rabat.
- Je veux comparer des fournisseurs de matériaux.
- J'ai besoin de matériaux pour construire une maison.

### Chat Messages

User messages:
- Right-aligned.
- Dark navy or subtle neutral background.
- Clearly separated from AI responses.

AI messages:
- Left-aligned.
- White or off-white background.
- Structured content.
- Minimal assistant icon.

Avoid making every AI response look like a large colored chat bubble.

### Message Composer

Position: Fixed at the bottom of the chat area.

Components:
- Multiline text input.
- Send button.
- Optional file attachment.
- Optional voice input if implemented.

Placeholder:

"Décrivez ce dont vous avez besoin..."

The composer should expand vertically when the user writes longer messages.

### AI Response Types

The AI must be able to return more than plain text.

Supported response types:

1. Normal text.
2. Requirement summary.
3. Follow-up questions.
4. Supplier cards.
5. Product cards.
6. Comparison tables.
7. RFQ preparation cards.
8. Confirmation actions.
9. Error and empty-result messages.

These should be implemented as reusable frontend components.

## C. Right Procurement Context Panel

Suggested width: 280–320px.

The panel displays the current procurement requirements.

### Sections

**Location**
- City.
- Delivery address, if provided.
- Delivery requirements.

**Materials**
- Material name.
- Quantity.
- Unit.
- Technical specifications.

**Budget**
- Budget range, if provided.

**Additional Requirements**
- Deadline.
- Preferred supplier characteristics.
- Other constraints.

### Interactions

Users should be able to edit or remove requirements.

The AI should use the updated context in subsequent searches.

The panel should be collapsible and responsive.

## 9. AI Chat Interaction Examples

### Scenario 1 — Initial Search

User:

"Je cherche 500 sacs de ciment à Marrakech."

Agent:

"Très bien. Vous recherchez 500 sacs de ciment à Marrakech.

Pour affiner votre recherche, avez-vous une préférence pour le type de ciment, par exemple CPJ 35 ou CPJ 45 ?"

The interface displays a follow-up question.

### Scenario 2 — Supplier Discovery

User provides the cement type.

Agent:

"J'ai identifié plusieurs fournisseurs correspondant à votre recherche."

Display supplier result cards.

Each card includes:
- Supplier name.
- Location.
- Verification status.
- Matching products.
- Delivery coverage.
- Confirmed price, if available.
- View profile.
- Select for quotation request.

### Scenario 3 — Supplier Comparison

User:

"Compare les trois premiers fournisseurs."

The AI calls the comparison service.

The interface displays a comparison table containing:
- Supplier.
- Product compatibility.
- Location.
- Delivery.
- Current price, if known.
- Minimum order quantity.
- Verification status.

The AI explains the differences.

### Scenario 4 — RFQ Preparation

User:

"Je veux demander un devis à ces deux fournisseurs."

The agent prepares an RFQ.

The interface displays a structured review card:
- Requested materials.
- Quantities.
- Specifications.
- Delivery location.
- Selected suppliers.
- Deadline.

The user must confirm before submission.

### Scenario 5 — No Results

Agent:

"Je n'ai pas trouvé de fournisseur correspondant exactement à ces critères."

The interface suggests:
- Expanding the delivery area.
- Removing optional specifications.
- Exploring nearby categories.
- Contacting suppliers to confirm availability.

Never display fabricated suppliers to avoid an empty state.

# 10. Structured AI Components

The chat workspace should use reusable components instead of rendering every response as text.

## Requirement Summary Card

Displays:
- Materials.
- Quantities.
- Specifications.
- Location.
- Delivery.
- Missing information.

Actions:
- Edit requirements.
- Confirm search.

## Supplier Result Card

Displays:
- Supplier identity.
- Verification status.
- Location.
- Matching products.
- Delivery information.
- Explainable match indicators.
- Profile link.
- Select action.

## Product Result Card

Displays:
- Product image.
- Product name.
- Technical specifications.
- Unit.
- Supplier.
- Price and availability, if confirmed.

## Supplier Comparison Table

Displays supplier information side by side.

The table must be readable on desktop and horizontally scrollable or stacked on mobile.

## RFQ Review Card

Displays the full quotation request before submission.

Actions:
- Edit.
- Cancel.
- Confirm and submit.

# 10b. Minimal Buyer RFQ Pages — `/app/rfqs` & `/app/rfqs/:id`

Authenticated buyer views linked from the AI workspace's **RFQs** sidebar shortcut (kept deliberately minimal—no full buyer analytics dashboard):

- **`/app/rfqs`:** Filterable list/table of submitted RFQs showing reference, requested items summary, delivery city, deadline, invited suppliers, received quote count, and status.
- **`/app/rfqs/:id`:** RFQ summary, invited suppliers' response status, side-by-side quotation comparison table (unit price, subtotal, delivery fee, tax, deterministic total, lead time, validity), and accept/reject actions.

## Follow-up Question Component

Displays selectable answers as small buttons or chips.

Example:

"Quel type de ciment recherchez-vous ?"

- CPJ 35.
- CPJ 45.
- Je ne sais pas encore.

These are actual interaction components, not decorative labels.

# 11. Supplier Dashboard — `/supplier/*`

The supplier dashboard should use a more traditional business application layout.

## Layout

**Left Sidebar**
- Overview.
- Business profile.
- Products.
- Incoming requests.
- Quotations.
- Analytics.
- Settings.

**Main Area**
- Page heading.
- Contextual actions.
- KPI cards.
- Tables and activity.

## Dashboard Home

KPI cards:
- New leads.
- Incoming quotation requests.
- Profile views.
- Accepted quotations.

Main sections:
- Recent RFQs.
- Pending responses.
- Recent quotations.
- Profile completion.
- Product alerts.

## Product Management

Use a data table with:
- Product image.
- Product name.
- Category.
- Unit.
- Price.
- Availability.
- Last updated.
- Actions.

Add and edit products through a dedicated form.

## Incoming Requests

A filterable inbox with:
- RFQ reference.
- Requested materials.
- Quantities.
- Delivery city.
- Date received.
- Deadline.
- Status.

The quotation submission form should calculate totals deterministically.

# 12. Admin Dashboard — `/admin/*`

Use a compact administration interface.

Sidebar:
- Overview.
- Supplier verification.
- Suppliers.
- Users.
- Products.
- Categories.
- RFQs.
- Reports.
- Settings.

The verification interface should allow administrators to review business documents and approve, reject, or request additional information.

# 13. Responsive Design

All interfaces must support desktop, tablet, and mobile.

## Desktop

- Full navigation.
- Three-column AI workspace.
- Multi-column supplier and product grids.
- Full comparison tables.
- Sidebar-based supplier dashboard.

## Tablet

- Reduced sidebar widths.
- Collapsible context panel.
- Two-column cards where appropriate.
- Scrollable tables.

## Mobile

- Hamburger navigation.
- Single-column content.
- Full-screen chat workspace.
- Conversation sidebar as drawer.
- Context panel as collapsible sheet.
- Fixed bottom chat composer.
- Stacked supplier cards.
- Horizontally scrollable comparison tables.

## Language Support Strategy

**MVP (Phase 1+):**
- French left-to-right (LTR) interface across all pages and navigation.
- AI agent and search bar accept French, Arabic, and Moroccan Darija (both Arabic and Latin script).

**Post-MVP Expansion:**
- Full Arabic right-to-left (RTL) UI translation and layout mirroring.
- Arabic typography (`IBM Plex Sans Arabic` / `Noto Sans Arabic`).
- Mirrored directional icons.

The underlying product categories should remain normalized regardless of the language used by the user.

# 14. Global UI States

Every data-driven page should include:

**Loading**
- Skeleton cards.
- Table skeletons.
- Chat response loading indicators.

**Empty**
- No suppliers found.
- No products available.
- No incoming RFQs.
- No conversations.

**Error**
- Clear error messages.
- Retry action.
- No silent failures.

**Success**
- Confirmation after saving a profile.
- Confirmation after creating a product.
- Confirmation after submitting an RFQ or quotation.

**Permission**
- Clear access-denied messages.
- Authentication prompts when required.

# 15. Implementation Order

Build the interface in this order:

### Stage 1 — Design System
- Colors.
- Typography.
- Buttons.
- Inputs.
- Cards.
- Badges.
- Navigation.
- Responsive containers.

### Stage 2 — Public Website
1. Homepage.
2. Supplier directory.
3. Materials catalogue.
4. Supplier profile.
5. How it works.
6. Become a supplier.

### Stage 3 — AI Workspace
1. Main workspace layout.
2. Conversation sidebar.
3. Chat messages.
4. Message composer.
5. Requirement summary.
6. Supplier result cards.
7. Comparison table.
8. RFQ review.
9. Right context panel.

### Stage 4 — Supplier Dashboard
1. Dashboard overview.
2. Business profile.
3. Product management.
4. Incoming requests.
5. Quotation submission.
6. Quotations history.
7. Analytics.

### Stage 5 — Admin Dashboard

Build supplier verification and management tools.

### Stage 6 — Testing
- Desktop.
- Tablet.
- Mobile.
- French.
- Arabic.
- Long AI responses.
- Empty results.
- Large supplier catalogues.
- Realistic procurement scenarios.

---

# Final UX Principle

BatiMatch AI should not force users to learn how to use a procurement application.

A buyer should be able to start by describing their needs in natural language. The AI agent translates that request into structured information, retrieves real suppliers and products, and guides the user through the next steps.

The interface then transforms the AI's results into useful cards, comparisons, forms, and actions.

**The chat is the entry point. The procurement workflow is the product.**