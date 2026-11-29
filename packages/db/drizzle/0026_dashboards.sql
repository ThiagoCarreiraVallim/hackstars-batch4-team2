CREATE TYPE "public"."dashboard_widget_kind" AS ENUM('metric', 'bars', 'series', 'report', 'comparison', 'list', 'timeline');--> statement-breakpoint
CREATE TABLE "dashboard_widgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dashboard_id" uuid NOT NULL,
	"ferramenta" text NOT NULL,
	"argumentos" jsonb NOT NULL,
	"kind" "dashboard_widget_kind" NOT NULL,
	"titulo" text NOT NULL,
	"x" integer NOT NULL,
	"y" integer NOT NULL,
	"w" integer NOT NULL,
	"h" integer NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dashboard_widgets_titulo_ck" CHECK (char_length("dashboard_widgets"."titulo") between 1 and 80),
	CONSTRAINT "dashboard_widgets_posicao_ck" CHECK ("dashboard_widgets"."x" >= 0 and "dashboard_widgets"."y" >= 0 and "dashboard_widgets"."w" between 1 and 12 and "dashboard_widgets"."h" between 1 and 24 and "dashboard_widgets"."x" + "dashboard_widgets"."w" <= 12)
);
--> statement-breakpoint
CREATE TABLE "dashboards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"compartilhado_com" "papel"[] DEFAULT '{}'::papel[] NOT NULL,
	"layout" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dashboards_nome_ck" CHECK (char_length("dashboards"."nome") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "dashboard_widgets" ADD CONSTRAINT "dashboard_widgets_dashboard_id_dashboards_id_fk" FOREIGN KEY ("dashboard_id") REFERENCES "public"."dashboards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dashboards" ADD CONSTRAINT "dashboards_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dashboard_widgets_dashboard_idx" ON "dashboard_widgets" USING btree ("dashboard_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dashboards_usuario_nome_uq" ON "dashboards" USING btree ("usuario_id",lower("nome"));--> statement-breakpoint
CREATE INDEX "dashboards_usuario_idx" ON "dashboards" USING btree ("usuario_id","atualizado_em");--> statement-breakpoint
CREATE INDEX "dashboards_compartilhado_idx" ON "dashboards" USING gin ("compartilhado_com");