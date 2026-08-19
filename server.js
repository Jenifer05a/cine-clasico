const express = require("express");
const axios = require("axios");
const { MongoClient } = require("mongodb");
require("dotenv").config();

const app = express();

app.use(express.json());


// ============================================================
// CONFIGURACIÓN
// ============================================================

const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "cineclasico";
const PAGE_ACCESS_TOKEN = process.env.PAGE_ACCESS_TOKEN;
const MONGODB_URI = process.env.MONGODB_URI;

const PORT = process.env.PORT || 3000;


// ============================================================
// MONGODB
// ============================================================

let db;
let usuariosCollection;

const mongoClient = new MongoClient(MONGODB_URI);

async function conectarMongoDB() {
    try {

        await mongoClient.connect();

        db = mongoClient.db("cine_clasico");

        usuariosCollection = db.collection("usuarios");

        console.log("✅ Conectado correctamente a MongoDB");

        // Índice para que cada usuario de Messenger sea único
        await usuariosCollection.createIndex(
            { messengerId: 1 },
            { unique: true }
        );

        console.log("✅ Colección de usuarios preparada");

    } catch (error) {

        console.error("❌ Error conectando a MongoDB:");
        console.error(error);

        process.exit(1);
    }
}


// ============================================================
// OBTENER O CREAR USUARIO
// ============================================================

async function obtenerUsuario(messengerId) {

    let usuario = await usuariosCollection.findOne({
        messengerId: messengerId
    });

    // --------------------------------------------------------
    // Si el usuario NO existe
    // --------------------------------------------------------

    if (!usuario) {

        usuario = {
            messengerId: messengerId,

            nombre: null,

            peliculasFavoritas: [],

            directoresFavoritos: [],

            actoresFavoritos: [],

            generosFavoritos: [],

            historial: [],

            fechaRegistro: new Date(),

            ultimaInteraccion: new Date()
        };

        await usuariosCollection.insertOne(usuario);

        console.log(`👤 Nuevo usuario registrado: ${messengerId}`);

    } else {

        // Actualizamos última interacción

        await usuariosCollection.updateOne(
            { messengerId: messengerId },
            {
                $set: {
                    ultimaInteraccion: new Date()
                }
            }
        );

        console.log(`👤 Usuario reconocido: ${messengerId}`);
    }

    return usuario;
}


// ============================================================
// GUARDAR HISTORIAL
// ============================================================

async function guardarInteraccion(
    messengerId,
    mensajeUsuario,
    respuestaBot
) {

    try {

        await usuariosCollection.updateOne(
            {
                messengerId: messengerId
            },
            {
                $push: {
                    historial: {
                        usuario: mensajeUsuario,
                        bot: respuestaBot,
                        fecha: new Date()
                    }
                },

                $set: {
                    ultimaInteraccion: new Date()
                }
            }
        );

        console.log("💾 Interacción guardada");

    } catch (error) {

        console.error("❌ Error guardando historial:");
        console.error(error);
    }
}


// ============================================================
// FUNCIÓN DEL CHATBOT
// ============================================================

function obtenerRespuesta(texto, usuario) {

    // Convertir a minúsculas, eliminar tildes y quitar espacios

    const textoLimpio = texto
        .toLowerCase()
        .trim()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");


    // ========================================================
    // RESPUESTAS
    // ========================================================

    const respuestas = {

        "hola":
`🎬 Bienvenid@ al Chatbot de Cine Clásico

Puedes consultar por cualquiera de estas opciones:

• Películas: Casablanca, Psicosis, Ciudadano Kane, Vértigo, Metrópolis, El Mago de Oz, 12 Hombres en Pugna, Cantando bajo la lluvia, Lo que el viento se llevó
• Directores: Hitchcock, Kubrick, Billy Wilder, Kurosawa
• Actores: Audrey Hepburn, Marilyn Monroe, Humphrey Bogart
• Extras: Escribe "recomiendame" o "frases"`,

        // ====================================================
        // PELÍCULAS
        // ====================================================

        "casablanca":
`🎬 Casablanca (1942)
👤 Director: Michael Curtiz
🎭 Reparto: Humphrey Bogart, Ingrid Bergman

📖 ¿De qué trata?
Durante la Segunda Guerra Mundial, Rick Blaine, dueño de un club nocturno en Marruecos, debe decidir entre mantener su neutralidad o ayudar a su antiguo amor (Ilsa) y a su esposo a escapar de los nazis.

💡 Dato curioso: La famosa frase "Tócala de nuevo, Sam" nunca se dice así en la película (la frase real es "Play it once, Sam"). Ganó 3 premios Oscar, incluyendo Mejor Película.`,

        "psicosis":
`🎬 Psicosis (1960)
👤 Director: Alfred Hitchcock
🎭 Reparto: Anthony Perkins, Janet Leigh

📖 ¿De qué trata?
Marion Crane huye tras robar dinero de su empresa y se hospeda en el solitario Bates Motel, atendido por el tímido Norman Bates y bajo la sombra de su dominante madre.

💡 Dato curioso: Fue la primera película estadounidense en mostrar un inodoro corriendo agua en pantalla. El sonido del apuñalamiento en la ducha se grabó clavando un cuchillo en un melón.`,

        "ciudadano kane":
`🎬 Ciudadano Kane (1941)
👤 Director: Orson Welles
🎭 Reparto: Orson Welles, Joseph Cotten

📖 ¿De qué trata?
Un grupo de periodistas investiga la turbulenta vida del magnate de la prensa Charles Foster Kane para descubrir el significado de su última palabra antes de morir: "Rosebud".

💡 Dato curioso: Orson Welles coescribió, dirigió y protagonizó la película con solo 25 años. Innovó la técnica del "enfoque profundo" (deep focus), permitiendo ver nítido tanto el primer plano como el fondo.`,

        "vertigo":
`🎬 Vértigo / De entre los muertos (1958)
👤 Director: Alfred Hitchcock
🎭 Reparto: James Stewart, Kim Novak

📖 ¿De qué trata?
John "Scottie" Ferguson, un detective retirado que sufre de acrofobia (miedo a las alturas), es contratado para vigilar a la esposa de un amigo, desarrollándose una obsesión fatal.

💡 Dato curioso: Inventó el efecto de cámara "Dolly Zoom" (alejar el zoom mientras la cámara avanza) para transmitir la sensación visual de vértigo al espectador.`,

        "metropolis":
`🎬 Metrópolis (1927)
👤 Director: Fritz Lang
🎭 Reparto: Gustav Fröhlich, Brigitte Helm

📖 ¿De qué trata?
En una distopía futurista del año 2026 dividida entre ricos en la superficie y obreros explotados en el subterráneo, el hijo del gobernante se enamora de una líder obrera y busca reconciliar a ambas clases.

💡 Dato curioso: Es la obra cumbre del Expresionismo Alemán y fue la primera película declarada Patrimonio de la Humanidad por la UNESCO.`,

        "el mago de oz":
`🎬 El Mago de Oz (1939)
👤 Director: Victor Fleming
🎭 Reparto: Judy Garland, Frank Morgan

📖 ¿De qué trata?
La joven Dorothy es transportada por un tornado desde Kansas a la fantástica tierra de Oz. Junto a un espantapájaros, un hombre de hojalata y un león cobarde, viaja para pedirle al Mago regresar a su hogar.

💡 Dato curioso: Fue pionera en el uso del Technicolor brillante al cambiar drásticamente del tono sepia (Kansas) a un mundo de colores al llegar a Oz.`,

        "12 hombres en pugna":
`🎬 12 Hombres en Pugna / 12 Angry Men (1957)
👤 Director: Sidney Lumet
🎭 Reparto: Henry Fonda, Lee J. Cobb

📖 ¿De qué trata?
Un jurado de 12 hombres debe decidir si un joven es culpable de homicidio. Lo que parece un veredicto rápido se complica cuando un solo jurado vota "no culpable" exigiendo debatir las pruebas.

💡 Dato curioso: Casi toda la película transcurre dentro de una sola habitación. El director cambió paulatinamente los lentes de la cámara a lo largo del filme para hacer que el espacio se sintiera cada vez más claustrofóbico.`,

        "cantando bajo la lluvia":
`🎬 Cantando bajo la lluvia (1952)
👤 Directores: Gene Kelly, Stanley Donen
🎭 Reparto: Gene Kelly, Debbie Reynolds

📖 ¿De qué trata?
Muestra el caótico y divertido paso del cine mudo al cine sonoro en Hollywood a finales de los años 20, entre enredos amorosos y micrófonos defectuosos.

💡 Dato curioso: Gene Kelly filmó la mítica escena de baile bajo la lluvia con 39 °C de fiebre. Mezclaron agua con leche para que las gotas se apreciaran bien en cámara.`,

        "lo que el viento se llevo":
`🎬 Lo que el viento se llevó (1939)
👤 Director: Victor Fleming
🎭 Reparto: Vivien Leigh, Clark Gable

📖 ¿De qué trata?
Ambientada en el sur de EE. UU. durante la Guerra Civil, narra la supervivencia y apasionada vida amorosa de la caprichosa Scarlett O'Hara tras el colapso de su estatus social.

💡 Dato curioso: Ganó 10 premios Oscar. La actriz Hattie McDaniel hizo historia al convertirse en la primera persona afroamericana en ganar un Premio de la Academia.`,

        // ====================================================
        // DIRECTORES
        // ====================================================

        "hitchcock":
`🎥 Alfred Hitchcock: "El Maestro del Suspenso".

Dirigió clásicos como Psicosis, Vértigo, La ventana indiscreta y Los pájaros.`,

        "kubrick":
`🎥 Stanley Kubrick:

Director perfeccionista conocido por 2001: Odisea del espacio, La naranja mecánica y El resplandor.`,

        "billy wilder":
`🎥 Billy Wilder:

Rey de la comedia y el cine negro. Dirigió Sunset Boulevard, Algunos prefieren quemarlo y El apartamento.`,

        "kurosawa":
`🎥 Akira Kurosawa:

Maestro del cine japonés. Sus películas como Los siete samuráis y Rashomon influyeron decisivamente en Hollywood.`,

        // ====================================================
        // ACTORES
        // ====================================================

        "audrey hepburn":
`🌟 Audrey Hepburn:

Ícono del cine y la moda.

Protagonizó Desayuno con diamantes, Roman Holiday y Sabrina.`,

        "marilyn monroe":
`🌟 Marilyn Monroe:

La mayor estrella de los años 50.

Destacó en Algunos prefieren quemarlo y La tentación vive arriba.`,

        "humphrey bogart":
`🌟 Humphrey Bogart:

Símbolo del cine negro y drama.

Protagonista de Casablanca, El halcón maltés y La reina de África.`,

        // ====================================================
        // EXTRAS
        // ====================================================

        "recomiendame":
`🍿 Recomendación especial:

"Sunset Boulevard" (1950) de Billy Wilder.

Una visión oscura y brillante sobre la decadencia de la era dorada de Hollywood.`,

        "frases":
`💬 "Frankly, my dear, I don't give a damn" — Lo que el viento se llevó (1939).

💬 "Presiento que este es el comienzo de una hermosa amistad" — Casablanca (1942).`
    };


    // ========================================================
    // PERSONALIZACIÓN
    // ========================================================

    if (
        textoLimpio.includes("hola") &&
        usuario &&
        usuario.nombre
    ) {

        return `🎬 ¡Hola nuevamente, ${usuario.nombre}!

Qué gusto volver a verte en Cine Clásico. 🍿

Puedes preguntarme por una película, director o actor.`;
    }


    // ========================================================
    // BÚSQUEDA ESPECÍFICA
    // ========================================================

    const clavesEspecificas = Object.keys(respuestas)
        .filter(clave => clave !== "hola");


    for (let clave of clavesEspecificas) {

        let claveLimpia = clave
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");


        if (textoLimpio.includes(claveLimpia)) {

            return respuestas[clave];

        }
    }


    // ========================================================
    // SALUDOS
    // ========================================================

    if (
        textoLimpio.includes("hola") ||
        textoLimpio.includes("buenas") ||
        textoLimpio.includes("inicio")
    ) {

        return respuestas["hola"];
    }


    // ========================================================
    // RESPUESTA POR DEFECTO
    // ========================================================

    return `No encontré esa película o director.

Intenta escribir:

🎬 Casablanca
🎬 Psicosis
🎬 Metrópolis
🎬 Vértigo
🎥 Hitchcock
🌟 Audrey Hepburn
🍿 recomiendame`;
}


// ============================================================
// WEBHOOK GET
// ============================================================

app.get("/webhook", (req, res) => {

    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];


    if (
        mode === "subscribe" &&
        token === VERIFY_TOKEN
    ) {

        console.log("✅ WEBHOOK_VERIFICADO CON ÉXITO");

        res.status(200).send(String(challenge));

    } else {

        res.sendStatus(403);
    }
});


// ============================================================
// WEBHOOK POST
// ============================================================

app.post("/webhook", async (req, res) => {

    const body = req.body;


    if (body.object === "page") {

        for (const entry of body.entry) {

            for (const event of entry.messaging || []) {

                if (
                    event.message &&
                    event.message.text
                ) {

                    const senderId = event.sender.id;

                    const texto = event.message.text;


                    console.log(
                        `💬 Mensaje de ${senderId}: "${texto}"`
                    );


                    try {

                        // ------------------------------------------------
                        // 1. OBTENER / CREAR USUARIO
                        // ------------------------------------------------

                        const usuario =
                            await obtenerUsuario(senderId);


                        // ------------------------------------------------
                        // 2. GENERAR RESPUESTA
                        // ------------------------------------------------

                        const respuesta =
                            obtenerRespuesta(
                                texto,
                                usuario
                            );


                        // ------------------------------------------------
                        // 3. GUARDAR CONVERSACIÓN
                        // ------------------------------------------------

                        await guardarInteraccion(
                            senderId,
                            texto,
                            respuesta
                        );


                        // ------------------------------------------------
                        // 4. ENVIAR RESPUESTA
                        // ------------------------------------------------

                        await enviarMensaje(
                            senderId,
                            respuesta
                        );


                    } catch (error) {

                        console.error(
                            "❌ Error procesando mensaje:"
                        );

                        console.error(error);

                    }
                }
            }
        }


        res.status(200).send("EVENT_RECEIVED");

    } else {

        res.sendStatus(404);
    }
});


// ============================================================
// ENVIAR MENSAJE A FACEBOOK
// ============================================================

async function enviarMensaje(id, texto) {

    try {

        await axios.post(

            "https://graph.facebook.com/v20.0/me/messages",

            {
                recipient: {
                    id: id
                },

                message: {
                    text: texto
                }
            },

            {
                params: {
                    access_token: PAGE_ACCESS_TOKEN
                }
            }
        );


        console.log(
            "🚀 Respuesta enviada correctamente."
        );


    } catch (error) {

        console.error(
            "❌ Error enviando mensaje a Facebook:"
        );

        console.error(
            error.response?.data ||
            error.message
        );
    }
}


// ============================================================
// INICIAR SERVIDOR
// ============================================================

async function iniciarServidor() {

    await conectarMongoDB();


    app.listen(PORT, () => {

        console.log(
            `🤖 Bot iniciado y escuchando en el puerto ${PORT}`
        );

        console.log(
            `🌐 Puerto: ${PORT}`
        );

    });
}


iniciarServidor();