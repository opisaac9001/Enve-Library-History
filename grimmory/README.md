# Enve Library · Second catalog

This directory builds the Angular and Spring Boot catalog in the [Enve Library stack](../README.md). Use the [root Compose file](../compose.yaml) for the complete installation. The service stores its index in MariaDB and its application files in a separate data volume.

[Library setup](../enve/GUIDE.md#folders) · [BookDrop](../enve/GUIDE.md#bookdrop) · [Accounts](../enve/GUIDE.md#accounts) · [Report an issue](https://github.com/opisaac9001/Enve-Library/issues)

## API Reference Docs

When enabled via `API_DOCS_ENABLED`, API reference documentation is available as both an `openapi.json` and as publicly accessible docs. The endpoints are:

- API reference docs are available at `http://localhost:6060/api/docs`
- OpenAPI JSON is available at `http://localhost:6060/api/openapi.json`

---

## Source and notices

Based on Grimmory 3.6.0. This modified distribution includes the Enve theme, navigation to Hearth, updated project links and changes to reading progress across formats. See the [license](LICENSE), [copyright notices](NOTICE) and [source history](../enve/SOURCES.md).
