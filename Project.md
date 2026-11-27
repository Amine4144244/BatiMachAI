# BatiMatch AI
## AI-Powered Construction Procurement Platform

**Tagline:** Build smarter. Source better.

## 1. What is BatiMatch AI?

BatiMatch AI is an AI-powered construction procurement platform designed to simplify how people and businesses in Morocco find construction materials, discover suppliers, and request and compare quotations.

Finding reliable construction suppliers can be time-consuming. Buyers often need to contact several businesses individually, explain their requirements repeatedly, compare prices manually, and verify whether suppliers deliver to their location.

BatiMatch AI aims to bring this process into one platform.

Instead of navigating complicated filters or searching through disconnected directories, users can describe what they need in natural language. An AI procurement agent helps understand their requirements, identify relevant materials and suppliers, and guide them through the procurement process.

**Example user request:**

"I'm building a house in Marrakech. I need 500 bags of cement, 2 tonnes of reinforcing steel, and delivery to my construction site."

The AI agent can:
1. Understand the construction requirements.
2. Extract materials, quantities, specifications, and location.
3. Identify relevant suppliers from the platform's verified catalogue.
4. Present matching suppliers and explain why they match.
5. Help prepare a Request for Quotation (RFQ).
6. Help compare quotations received from suppliers.

The platform serves two main groups:

- **Buyers:** Individuals, builders, contractors, and construction companies looking for materials and suppliers.
- **Suppliers:** Construction-material businesses that want to showcase their products, receive qualified requests, and manage quotations.

The platform launches with a Morocco-wide ambition, while actual supplier coverage will depend on verified suppliers and their delivery zones.

## 2. Main Product Features

### AI Supplier Discovery
Users describe their construction needs in French or Moroccan Arabic (Darija). The AI agent extracts their requirements and searches the supplier catalogue.

### Intelligent Supplier Matching
A matching engine identifies suppliers based on:
- Product and category compatibility.
- Technical specifications.
- Location and delivery coverage.
- Availability, when confirmed.
- Minimum order quantities.
- Price, when current information is available.
- Supplier verification status.

### Product Catalogue
Suppliers can publish and manage their construction materials, including descriptions, categories, specifications, units, prices, minimum quantities, and availability.

### Request for Quotation (RFQ)
Buyers can prepare structured requests containing materials, quantities, specifications, delivery locations, and deadlines. They can select suppliers to invite.

### Quotation Management
Suppliers receive requests and submit quotations. Buyers can compare offers based on:
- Unit prices.
- Product specifications.
- Subtotals and delivery fees.
- Applicable taxes.
- Total costs.
- Delivery times.
- Quotation validity.

### Supplier Dashboard
Suppliers have a dedicated workspace to manage their business profile, products, incoming RFQs, quotations, and performance.

### Admin Management
Administrators can verify suppliers, moderate catalogue content, manage users, and monitor platform activity.

## 3. Technologies and Architecture

The platform uses a modern full-stack architecture, separating the frontend, backend, AI services, and database.

### Frontend

**React + Vite**
- React for reusable UI components and application structure.
- Vite for development and production builds.
- Tailwind CSS for styling.
- shadcn/ui for consistent interface components.
- React Router for navigation.
- A streaming-compatible chat interface for the AI workspace.

### Backend

**Python + FastAPI**
- REST API for platform operations.
- Authentication and authorization.
- Supplier and product management.
- RFQ and quotation workflows.
- AI agent integration.
- Business rules and data validation.

### Database

**PostgreSQL + pgvector**
- PostgreSQL stores relational data such as users, suppliers, products, RFQs, and quotations.
- pgvector supports semantic search and retrieval where appropriate.
- JSONB stores flexible product specifications and conversation context.

This relational approach is useful because procurement involves connected entities and financial calculations that require data integrity.

### Authentication and File Storage

**FastAPI + PostgreSQL Auth & Local Disk Storage (MVP)**
- FastAPI manages user authentication and authorization (password hashing, JWT access/refresh tokens or HTTP-only sessions, and role-based access control for buyers, suppliers, and admins) backed directly by PostgreSQL tables.
- Public discovery (`/`, `/suppliers`, `/materials`, `/suppliers/:slug`) is open to all visitors, while using the AI procurement workspace (`/app/chat/:conversationId`) and submitting RFQs require registration or sign-in.
- Actual uploaded files (supplier documents, product images, and RFQ attachments) are stored on local disk (`./uploads`, served via FastAPI/Nginx) for MVP/dev behind a simple storage interface, while PostgreSQL stores only file metadata and URLs/paths (making it straightforward to swap in S3-compatible object storage later).

### AI and LLM Integration

The primary AI provider is **NVIDIA Build** (`https://integrate.api.nvidia.com/v1`), accessed through an OpenAI-compatible Python client configured via environment variables (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`).

Selecting models with verified tool-calling support and strong French/Darija comprehension keeps the integration reliable while avoiding tight coupling to a single model or provider.

### Initial Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React + Vite |
| Styling | Tailwind CSS + shadcn/ui |
| Backend | Python + FastAPI |
| Database | PostgreSQL |
| Vector Search | pgvector |
| Authentication | FastAPI JWT/session auth backed by PostgreSQL |
| File Storage | Local disk (`./uploads` via FastAPI/Nginx) + PostgreSQL metadata |
| AI Integration | NVIDIA Build (OpenAI-compatible API) |
| Agent Orchestration | Python initially, LangGraph later if needed |
| Deployment | Vercel + managed Python hosting |

## 4. The AI Procurement Agent

The AI agent is one of the central features of BatiMatch AI.

It is not simply a chatbot that answers general construction questions. It acts as an intelligent interface to the platform's procurement capabilities.

Its responsibility is to understand user requirements, call appropriate tools, retrieve real platform data, and guide users through procurement workflows.

### Agent Workflow

**Step 1 — Understand the request**

The user sends a natural-language message.

Example:

"Je cherche 300 sacs de ciment CPJ 45 à Casablanca avec livraison."

The agent identifies:
- Material: Cement.
- Quantity: 300 bags.
- Specification: CPJ 45.
- Location: Casablanca.
- Delivery: Required.

**Step 2 — Extract structured requirements**

The agent converts the message into structured data that the backend can validate.

**Step 3 — Search the platform**

The agent calls backend tools to retrieve matching products and suppliers.

**Step 4 — Present results**

The frontend displays supplier cards containing verified information such as:
- Business name.
- Location.
- Relevant products.
- Verification status.
- Delivery coverage.
- Confirmed prices, if available.

**Step 5 — Guide the procurement process**

The agent can help the buyer refine requirements, select suppliers, prepare an RFQ, and compare submitted quotations.

### Agent Tools

The agent interacts with the platform through predefined tools:

| Tool | Responsibility |
|---|---|
| `extract_requirements` | Extract materials, quantities, specifications, and location |
| `search_products` | Search the product catalogue |
| `search_suppliers` | Find relevant suppliers |
| `get_supplier_details` | Retrieve supplier profile information |
| `compare_suppliers` | Compare supplier matches |
| `create_rfq` | Prepare and create a quotation request |
| `get_quotation_status` | Retrieve quotation statuses |
| `compare_quotations` | Compare submitted offers |

### Agent Architecture

The initial implementation will use explicit Python orchestration rather than immediately introducing a complex multi-agent framework.

The flow is:

1. Receive user message.
2. Send relevant conversation context to the LLM.
3. Identify the required tool.
4. Execute the tool through validated backend services.
5. Return tool results to the LLM.
6. Generate a response and structured UI data.
7. Display the result in the chat workspace.

LangGraph can be introduced later if the application requires more complex state management, branching, retries, persistent workflows, or human approval steps.

### Important AI Safety and Reliability Rules

The agent must:
- Never invent suppliers, prices, stock levels, or delivery availability.
- Use actual database results for supplier recommendations.
- Explain why suppliers match the request.
- Distinguish confirmed information from unavailable information.
- Never access another supplier's private quotations.
- Never submit commercial requests without the user's confirmation.
- Use deterministic backend calculations for quotation totals.

The AI recommends and explains; the backend validates and executes.

## 5. Application Layouts and Pages

The current scope excludes a full buyer analytics dashboard. Buyers interact with the platform through the public website, supplier discovery pages, the dedicated AI procurement workspace, and two minimal buyer RFQ pages (`/app/rfqs` and `/app/rfqs/:id`) to track submitted requests and compare incoming quotations.

### A. Public Website

**1. Homepage — `/`**

The main landing page introduces BatiMatch AI and encourages visitors to start a procurement search.

Sections:
- Navigation bar and language selector.
- Hero section with a prominent AI search interface.
- Example prompts and material-category shortcuts.
- Trusted supplier logos (only real participating suppliers).
- Construction material categories.
- How the platform works.
- Platform benefits.
- Genuine testimonials when available.
- Become a supplier section.
- Footer.

The hero AI input is the main conversion point.

**2. Supplier Directory — `/suppliers`**

A public directory where visitors can discover construction suppliers.

Features:
- Search by supplier, product, or category.
- Filter by city and region.
- Verified supplier filter.
- Delivery availability.
- Category filters.
- Supplier cards and pagination.

**3. Materials — `/materials`**

A public catalogue of construction materials.

Features:
- Material categories.
- Product search.
- Technical specifications.
- Supplier information.
- Units and minimum quantities.
- Price display when verified, otherwise "Prix sur demande".

**4. Supplier Profile — `/suppliers/:slug`**

A public profile for each supplier.

Sections:
- Business identity and verification status.
- Description and contact information.
- Location and delivery zones.
- Product catalogue.
- Reviews, when available.
- Request quotation action.

**5. How It Works — `/how-it-works`**

Explains the procurement process for buyers and suppliers.

**6. Become a Supplier — `/become-a-supplier`**

Explains supplier benefits and provides a registration and business verification process.

### B. Dedicated AI Workspace

**Route: `/app/chat/:conversationId`**

This is the main interactive workspace for buyers.

Its design takes inspiration from the Morphic AI Answer Engine interface.

It has three main areas:

**Left Sidebar**
- New conversation.
- Previous conversations.
- Saved searches.
- Projects and RFQs shortcuts.
- Account and settings.

**Center Chat Area**
- Conversation history.
- User and AI messages.
- Streaming responses.
- Supplier result cards.
- Material cards.
- Comparison tables.
- Follow-up questions.
- RFQ preparation and confirmation.
- Message composer and attachments.

**Right Context Panel**
- Current location.
- Required materials.
- Quantities.
- Technical specifications.
- Delivery requirements.
- Budget, if provided.
- Editable procurement requirements.

The right panel can be collapsed to provide more space for the conversation.

The homepage hero input prompts unauthenticated visitors to sign in or register (preserving their prompt) before creating a conversation and navigating to this workspace.

**Minimal Buyer RFQ Pages — `/app/rfqs` & `/app/rfqs/:id`**

Accessible from the workspace's `RFQs` shortcut (requires sign-in):
- **`/app/rfqs`:** List of the buyer's submitted RFQs with reference, requested materials, target city, invited supplier count, quotation count, deadline, and status.
- **`/app/rfqs/:id`:** Full RFQ details alongside all received supplier quotations, deterministic side-by-side price/delivery comparison, and actions to accept or decline an offer.

### C. Supplier Dashboard

**Routes: `/supplier/*`**

This is the main authenticated dashboard currently included in the product scope.

Its purpose is to help suppliers manage their presence and convert incoming requests into business opportunities.

**1. Dashboard — `/supplier/dashboard`**

Overview of supplier activity.

Includes:
- Business verification status.
- Profile completion.
- New leads.
- Incoming quotation requests.
- Profile views.
- Accepted quotations or won requests.
- Pending responses.
- Recent activity.
- Product availability alerts.

**2. Business Profile — `/supplier/profile`**

Manage:
- Business name and description.
- Logo and images.
- Contact information.
- Business address.
- Delivery zones.
- Categories.
- Verification documents.
- Business hours and payment terms.

**3. Product Management — `/supplier/products`**

Manage the supplier's catalogue.

Features:
- Product list.
- Add and edit products.
- Categories and specifications.
- Unit and minimum order quantity.
- Price and availability.
- Stock information.
- Product images.
- Price update timestamps.

**4. Incoming Requests — `/supplier/requests`**

A dedicated RFQ inbox.

Includes:
- New requests.
- Pending responses.
- Submitted quotations.
- Accepted or rejected requests.
- Expired requests.

**5. Request Details — `/supplier/requests/:id`**

Displays the buyer's request, required products, quantities, specifications, delivery location, deadline, and relevant attachments.

Suppliers can prepare and submit a quotation.

**6. Quotations — `/supplier/quotations`**

A history of submitted quotations and their statuses.

**7. Analytics — `/supplier/analytics`**

Performance indicators:
- Profile views.
- Search appearances.
- Incoming RFQs.
- Response rate.
- Average response time.
- Accepted quotations.
- Lead conversion.

Revenue should only be displayed if actual transactions are recorded and verified.

### D. Admin Dashboard

**Routes: `/admin/*`**

The admin interface manages the platform's operations.

Includes:
- Platform overview.
- Supplier verification queue.
- Supplier and user management.
- Product and category moderation.
- RFQ monitoring.
- Reports and reviews.
- Audit logs and platform settings.

## 6. Brand Identity and Visual Direction

**Brand name:** BatiMatch AI

**Tagline:** Build smarter. Source better.

The visual identity should communicate trust, construction expertise, and modern technology.

### Color Palette

| Color | Hex | Purpose |
|---|---|---|
| Deep Navy | `#172B3A` | Main text, navigation, headings |
| Construction Orange | `#E58A35` | Primary actions and highlights |
| Off-white | `#F7F7F4` | Main page backgrounds |
| Concrete Grey | `#E7E9E8` | Borders and secondary surfaces |

### Typography
- Manrope or Inter for headings.
- Inter for body text.
- IBM Plex Sans Arabic or Noto Sans Arabic for Arabic interfaces.

### Design Principles
- Professional and minimal.
- Clear hierarchy.
- Strong whitespace.
- Subtle borders and shadows.
- Consistent cards and buttons.
- Real construction photography.
- Responsive layouts.
- **French UI first for MVP** (while the AI agent accepts French, Arabic, and Darija user input); full Arabic right-to-left (RTL) interface support follows in a subsequent phase.

Avoid generic AI visuals, excessive purple gradients, and unnecessary glowing effects.

## 7. Main Database Entities

The core database will contain:

- `users`
- `user_sessions` (or refresh tokens)
- `media_files` (file metadata & local `./uploads` paths/URLs)
- `suppliers`
- `supplier_members`
- `categories`
- `products`
- `supplier_delivery_zones`
- `conversations`
- `messages`
- `projects`
- `rfqs`
- `rfq_items`
- `rfq_invitations`
- `quotations`
- `quotation_items`
- `reviews`
- `saved_suppliers`
- `notifications`
- `supplier_documents`
- `audit_logs`

Important relationships:

- One supplier can manage multiple products.
- One buyer can create multiple RFQs.
- One RFQ can contain multiple requested items.
- One RFQ can receive multiple supplier quotations.
- One quotation can contain multiple quotation items.
- One conversation can contain multiple messages.

## 8. Development Priorities

Development should be incremental rather than attempting to implement the entire platform at once.

### Phase 1 — Visual Foundation
- Establish design system.
- Build homepage.
- Build public supplier directory.
- Build supplier profile.
- Create responsive layouts.

### Phase 2 — AI Workspace
- Build dedicated chat interface.
- Implement conversation management.
- Connect LLM provider.
- Implement requirement extraction.
- Build supplier search tools.
- Display structured supplier results.

### Phase 3 — Supplier Dashboard
- Supplier authentication.
- Business profile management.
- Product catalogue management.
- Incoming RFQ inbox.
- Quotation submission.
- Supplier analytics.

### Phase 4 — Procurement Workflows
- RFQ creation and invitation.
- Quotation management.
- Comparison interface.
- Deterministic price calculations.
- Notifications.

### Phase 5 — Administration and Reliability
- Supplier verification.
- Admin moderation.
- Authorization and data privacy.
- Error handling and audit logs.
- Testing and deployment.

## 9. Critical Success Factors

BatiMatch AI is not successful merely because its AI agent can answer questions.

Its real value depends on whether users can obtain useful, reliable supplier matches and receive relevant quotations.

The most important challenges are:

1. **Supplier acquisition:** Build a real supplier catalogue before promising nationwide coverage.
2. **Data accuracy:** Keep product specifications, prices, and availability up to date.
3. **Matching quality:** Make supplier recommendations explainable and based on actual data.
4. **Supplier engagement:** Ensure businesses respond to incoming RFQs.
5. **Trust:** Verify supplier identities and protect private commercial information.
6. **User experience:** Make the procurement process simpler than contacting suppliers individually.

The initial priority should be to establish a reliable supplier network and validate whether real buyers receive useful quotations.

---

## Final Product Vision

BatiMatch AI is an AI-powered construction procurement platform where buyers describe what they need in natural language, discover relevant suppliers, and manage quotation requests through an intelligent procurement workspace.

Suppliers receive a dedicated dashboard to manage their business profiles, products, incoming requests, and quotations.

The AI agent connects these experiences by translating natural-language requirements into structured procurement actions backed by real platform data.

**The objective is not to build another construction directory or chatbot. It is to make construction sourcing simpler, more transparent, and more intelligent.**