# DevFocus for YouTube (Chrome Extension)

A Manifest V3 Chrome extension that runs **only on YouTube (`youtube.com`)**, hiding distracting videos (vlogs, gaming, music, pranks, Shorts, etc.) so only **programming, computer science, and your custom learning topics** appear.

## Features

- **15 Built-in Programming & CS Topic Packs** (all individually toggleable):
  - **Java & JVM** (Java, JVM, Maven, Gradle, Hibernate, JPA, Kotlin, Concurrency)
  - **Spring & Spring Boot** (Spring Boot, Security, Cloud, WebFlux, Data JPA)
  - **DSA & Algorithms** (LeetCode, DP, Trees, Graphs, Sliding Window, Competitive Programming)
  - **Computer Networking** (TCP/IP, HTTP/2/3, DNS, BGP, TLS, gRPC, WebSockets, Load Balancers)
  - **High-Level Design (HLD)** (System Design, Microservices, Kafka, Redis, Sharding, CAP Theorem)
  - **Low-Level Design (LLD) & OOP** (Machine Coding, SOLID, Design Patterns, Clean Architecture)
  - **Databases & Storage** (SQL, PostgreSQL, MySQL, MongoDB, Indexing, ACID, B-Trees, LSM Trees)
  - **Operating Systems & Linux** (Linux Kernel, Deadlocks, Virtual Memory, Shell Scripting)
  - **Web Dev & JS/TS** (JavaScript, TypeScript, React, Next.js, Node.js, Angular, GraphQL)
  - **Programming Languages** (Python, C, C++, C#/.NET, Go, Rust, Ruby, PHP, Compilers)
  - **Cloud, Docker & DevOps** (Docker, Kubernetes, AWS, GCP, Azure, Terraform, CI/CD)
  - **AI, ML & Data Engineering** (PyTorch, LLMs, RAG, LangChain, Spark, Airflow)
  - **Git, Testing & SWE** (Git/GitHub, Playwright, TDD, Debugging, Coding Interviews)
  - **Cybersecurity & Auth** (OAuth2, JWT, OWASP, Cryptography)
  - **Mobile Development** (Android, Jetpack Compose, iOS/SwiftUI, Flutter, React Native)
- **Custom Topics**: Add any custom topic (comma-separated bulk entry supported), toggle them on/off, or remove them — YouTube tabs update live without reloading.
- **Trusted Channels Whitelist**: Whitelist favorite programming channels so all their videos show regardless of title wording.
- **Smart False-Positive Prevention**: Boundary-aware matching handles symbols like `C++20`, `C#`, `.NET`, `HTTP/3`, and `Spring-Boot`, while blocking noisy collisions like *"My Parents React to..."*, *"Minecraft Java Edition"*, *"Taylor Swift"*, and *"Rust Raid"*.
- **Focus Controls**: Hide YouTube Shorts, filter video endscreen recommendations, optionally hide comments, and pause/resume anytime from the popup or floating status pill.

## How to Install in Chrome

1. **Download the code** (clone or download ZIP from GitHub):
   ```bash
   git clone https://github.com/asifali24/youtube-dev-focus.git
   ```
2. Open Chrome and navigate to `chrome://extensions`.
3. Turn on **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked**.
5. Select the cloned/unzipped folder (e.g., `/path/to/youtube-dev-focus`).
6. Pin **DevFocus for YouTube** to your Chrome toolbar and open `https://www.youtube.com`.

## Optional: Built-in Ad Blocker Branch

Need a built-in YouTube ad blocker as well (sponsored card removal, YouTube-only ad request blocking, auto-skip video ads, and a live **Ads Blocked** counter)? Switch to or clone the dedicated [`feature/ad-blocker`](https://github.com/asifali24/youtube-dev-focus/tree/feature/ad-blocker) branch:

```bash
git clone -b feature/ad-blocker https://github.com/asifali24/youtube-dev-focus.git
```

## License

Copyright (c) 2026 Asif Ali. **All Rights Reserved.**  
This source code is publicly visible for transparency and personal use only. Modification, redistribution, republishing, or commercial use is not permitted without prior written permission. See [LICENSE](./LICENSE) for details.

