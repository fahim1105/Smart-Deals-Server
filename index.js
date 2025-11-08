const express = require('express');
const cors = require('cors');
require('dotenv').config()
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const app = express()
const port = process.env.PORT || 3000;

const admin = require("firebase-admin");
const serviceAccount = require("./smart-deals-firebase-admin-sdk-key.json");
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});


// middleware

app.use(cors());
app.use(express.json())

const logger = (req, res, next) => {
    console.log("Login information")
    next()
}
const VerifyFirebaseToken = async (req, res, next) => {
    // console.log("in the verify middleware", req.headers.authorization)
    if (!req.headers.authorization) {
        return res.status(401).send({ message: "Unauthorized access" })
    }
    const token = req.headers.authorization.split(' ')[1]
    if (!token) {
        return res.status(401).send({ message: "Unauthorized access" })

    }
    try {
        const userInfo = await admin.auth().verifyIdToken(token);
        req.token_email = userInfo.email;
        // console.log("after token validation",userInfo)
        next()

    }
    catch {
        return res.status(401).send({ message: "Unauthorized access" })
    }
}

// console.log(process.env)
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.on2llad.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

app.get('/', (req, res) => {
    res.send('Smart Deals Server is Running')
})

async function run() {
    try {
        await client.connect();

        const database = client.db("smart_Deals");
        const ProductCollection = database.collection("Products");
        const BidsCollection = database.collection("Bids")
        const UsersCollection = database.collection("Users")

        // User Related API

        app.post('/users', async (req, res) => {
            const newUser = req.body;
            // Check is the email exist on DB
            const email = req.body.email;
            const query = { email: email }
            const existingUser = await UsersCollection.findOne(query);
            if (existingUser) {
                res.send({ message: "User already exist" })
            }
            else {
                const result = await UsersCollection.insertOne(newUser)
                res.send(result);
            }
        })

        // Latest Products Related API

        app.get('/latest-products', async (req, res) => {
            const cursor = ProductCollection.find().sort({ created_at: -1 }).limit(6);
            const result = await cursor.toArray();
            res.send(result)
        })

        // Products Related API

        app.get('/products', async (req, res) => {
            // Search with specific email>>>>> start
            console.log(req.query);
            const email = req.query.email;
            const query = {};
            if (email) {
                query.email = email
            }
            // End
            const cursor = ProductCollection.find(query);
            const result = await cursor.toArray();
            res.send(result)
        })

        app.get('/products/bids/:productId', VerifyFirebaseToken, async (req, res) => {
            const productId = req.params.productId;
            const query = { product: productId };
            const cursor = BidsCollection.find(query).sort({ bid_price: -1 })
            const result = await cursor.toArray();
            res.send(result);
        })

        app.get('/products/:id', async (req, res) => {
            const id = req.params.id;
            const query = { _id: id }
            const result = await ProductCollection.findOne(query);
            res.send(result)
        })

        app.post('/products',VerifyFirebaseToken, async (req, res) => {
            // console.log("Hey",req.headers)
            const newProduct = req.body;
            const result = await ProductCollection.insertOne(newProduct)
            res.send(result);
        })

        app.delete('/products/:id', async (req, res) => {
            const id = req.params.id;
            const query = { _id: id } ;
            // ghfdfghjgfdgh
            const result = await ProductCollection.deleteOne(query);
            res.send(result)
        })

        app.patch('/products/:id', async (req, res) => {
            const id = req.params.id;
            const updatedProduct = req.body;
            const query = { _id: id };
            const update =
            {
                $set:
                {
                    name: updatedProduct.name,
                    price: updatedProduct.Price
                }
            };
            const options = {};
            const result = await ProductCollection.updateOne(query, update, options);
            res.send(result)
        })

        // Bids Related API

        app.get('/bids', logger, VerifyFirebaseToken, async (req, res) => {
            // console.log(req.headers)
            const email = req.query.email;
            const query = {};
            if (email) {
                if (email !== req.token_email) {
                    return res.status(403).send({ message: "Forbidden Access" })
                }
                query.buyer_email = email;
            }
            const cursor = BidsCollection.find(query);
            const result = await cursor.toArray();
            res.send(result)
        })

        app.get('/bids/:id', VerifyFirebaseToken, async (req, res) => {
            const id = req.params.id;
            const query = { _id: new ObjectId(id) };
            const result = await BidsCollection.findOne(query);
            res.send(result)
        })

        app.post('/bids', async (req, res) => {
            const newBid = req.body;
            const result = await BidsCollection.insertOne(newBid);
            res.send(result);
        })

        app.delete('/bids/:id', async (req, res) => {
            const id = req.params.id;
            const query = { _id: new ObjectId(id) };
            const result = await BidsCollection.deleteOne(query);
            res.send(result);
        })

        app.patch('/bids/:id', async (req, res) => {
            const id = req.params.id;
            const updatedBids = req.body;
            const query = { _id: new ObjectId(id) };
            const update =
            {
                $set:
                {
                    name: updatedBids.buyer_name,
                    price: updatedBids.bid_price,
                }
            };
            const options = {};
            const result = await BidsCollection.updateOne(query, update, options);
            res.send(result)
        })

        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);

app.listen(port, () => {
    console.log(`Smart Server is Running on port ${port}`)
})
