import express from 'express';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import cors from 'cors'
import path from 'path';
import dbConnect from './utills/dbConnect.js';
import Enquiry from './models/Enquiry.js';

dotenv.config();

const app = express();

app.use(cors({
  // origin: "http://103.205.141.41:9000", 
  origin: process.env.FRONTEND_URI,
  credentials: true
},

  // )); 
));

dbConnect();

app.use(express.json());

//captcha verification
const verifyCaptcha = async (captchaToken) => {
  try {
    const response = await fetch(
      "https://api.hcaptcha.com/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          secret: process.env.HCAPTCHA_SECRET,
          response: captchaToken,
        }),
      }
    );

    const result = await response.json();

    return result.success === true;
  } catch (error) {
    console.error("hCaptcha verification failed:", error.message);
    return false;
  }
};

app.post('/send-mail', async (req, res) => {
  try {
    const { name, email, subject, message, captchaToken } = req.body;

    // 1. Check CAPTCHA token
    if (!captchaToken) {
      return res.status(400).json({
        success: false,
        message: "Please complete the CAPTCHA.",
      });
    }

    // 2. Verify token with hCaptcha
    const isCaptchaValid = await verifyCaptcha(captchaToken);

    if (!isCaptchaValid) {
      return res.status(400).json({
        success: false,
        message: "CAPTCHA verification failed. Please try again.",
      });
    }
    // console.log('come ')
    if (!name || !email || !subject || !message) {
      return res.status(400).json({ error: "Please fill in all fields." });
    }

    // Construct HTML content for the email using contact form data
    const htmlContentofMail = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>New Contact Form Submission</title>
        <style>
          body {
            font-family: Arial, sans-serif;
            background-color: #f4f4f4;
            margin: 0;
            padding: 20px;
          }
          .email-container {
            max-width: 600px;
            margin: 0 auto;
            background: #ffffff;
            padding: 30px;
            border-radius: 8px;
            box-shadow: 0 0 10px rgba(0,0,0,0.1);
          }
          h2 {
            color: #1e40af;
            text-align: center;
          }
          p {
            color: #333333;
            line-height: 1.6;
          }
          .info-box {
            background-color: #e0e7ff;
            border-left: 4px solid #3b82f6;
            padding: 15px;
            margin-top: 20px;
            font-family: monospace;
          }
          .footer {
            text-align: center;
            margin-top: 30px;
            color: #888888;
            font-size: 13px;
          }
        </style>
      </head>
      <body>
        <div class="email-container">
          <h2>New Contact Form Submission</h2>
          <p><strong>Name:</strong> ${name}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Subject:</strong> ${subject}</p>
          <div class="info-box">
            <p><strong>Message:</strong></p>
            <p>${message.replace(/\n/g, '<br>')}</p>
          </div>
          <p>This message was sent from the ICA Website Contact Form.</p>
          <div class="footer">© ${new Date().getFullYear()} ICA. All rights reserved.</div>
        </div>
      </body>
      </html>
    `;

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.USER_EMAIL,
        pass: process.env.EMAIL_PASS,
      },
    });

    const mailOptions = {
      from: `"ICA Website Contact" <${process.env.USER_EMAIL}>`,
      to: process.env.RECEIVER_EMAIL || process.env.USER_EMAIL,
      cc: process.env.CC_RECEIVER_EMAIL,
      subject: `Contact Form: ${subject}`,
      html: htmlContentofMail,
      replyTo: email,
    };

    let info = await transporter.sendMail(mailOptions);

    // Success response
    res.json({ message: "Email sent successfully", info });

  } catch (error) {
    console.error('Error while sending mail:', error);
    res.status(500).json({ error: "Failed to send email" });
  }
});

app.post('/save-enquiry', async (req, res) => {
  try {
    const { name, email, phone, captchaToken } = req.body;

    // Validation - check all required fields
    if (!name || !email || !phone) {
      return res.status(400).json({ error: "Please fill in all required fields (Name, Email, Phone)." });
    }

    // 1. Check CAPTCHA token
    if (!captchaToken) {
      return res.status(400).json({
        success: false,
        message: "Please complete the CAPTCHA.",
      });
    }

    // 2. Verify token with hCaptcha
    const isCaptchaValid = await verifyCaptcha(captchaToken);

    if (!isCaptchaValid) {
      return res.status(400).json({
        success: false,
        message: "CAPTCHA verification failed. Please try again.",
      });
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    // Phone validation (10 digits)
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(phone.replace(/[^0-9]/g, ''))) {
      return res.status(400).json({ error: "Please enter a valid phone number (10 digits)." });
    }

    // Create new enquiry record
    const newEnquiry = new Enquiry({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim()
    });

    // Save to database
    const savedEnquiry = await newEnquiry.save();

    // Simple confirmation email to user
    const userEmailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>Demo Enquiry Received - ICA</title>
        <style>
          body {
            font-family: 'Arial', sans-serif;
            background-color: #f5f5f5;
            margin: 0;
            padding: 0;
          }
          .container {
            max-width: 600px;
            margin: 20px auto;
            background: #ffffff;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            overflow: hidden;
          }
          .header {
            background: linear-gradient(135deg, #2563eb, #10b981);
            color: white;
            padding: 30px;
            text-align: center;
          }
          .header h1 {
            margin: 0;
            font-size: 24px;
          }
          .content {
            padding: 30px;
          }
          .message {
            font-size: 16px;
            color: #333;
            line-height: 1.6;
            margin-bottom: 20px;
          }
          .footer {
            background-color: #f5f5f5;
            padding: 20px;
            text-align: center;
            font-size: 12px;
            color: #666;
            border-top: 1px solid #e0e0e0;
          }
          .contact {
            margin: 15px 0;
            padding: 15px;
            background: #f0f9ff;
            border-left: 4px solid #2563eb;
            border-radius: 4px;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Thank You for Your Interest!</h1>
          </div>
          <div class="content">
            <div class="message">
              <p>Hello ${name},</p>
              <p>Thank you for booking a demo with <strong>Impetus Consulting Associates (ICA)</strong>.</p>
              <p>We have received your request and our team will contact you shortly at <strong>${email}</strong> or <strong>${phone}</strong>.</p>
              <p>We look forward to showing you how our solutions can transform your healthcare operations!</p>
            </div>
            <div class="contact">
              <p><strong>📞 Need help?</strong><br>
              Call us: +91 8441818414<br>
              Email: support@icaimpetus.com</p>
            </div>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Impetus Consulting Associates Pvt. Ltd. | All Rights Reserved</p>
          </div>
        </div>
      </body>
      </html>
    `;

    // Simple notification email to admin
    const adminEmailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <title>New Demo Enquiry - ICA</title>
        <style>
          body {
            font-family: 'Arial', sans-serif;
            background-color: #f5f5f5;
            margin: 0;
            padding: 0;
          }
          .container {
            max-width: 600px;
            margin: 20px auto;
            background: #ffffff;
            border-radius: 8px;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            overflow: hidden;
          }
          .header {
            background: linear-gradient(135deg, #dc2626, #ea580c);
            color: white;
            padding: 25px;
            text-align: center;
          }
          .header h1 {
            margin: 0;
            font-size: 22px;
          }
          .content {
            padding: 25px;
          }
          .detail-box {
            background-color: #fef3c7;
            border-left: 4px solid #f59e0b;
            padding: 20px;
            margin: 15px 0;
            border-radius: 4px;
          }
          .detail-row {
            margin: 10px 0;
            font-size: 14px;
            color: #333;
          }
          .label {
            font-weight: bold;
            color: #dc2626;
            display: inline-block;
            width: 100px;
          }
          .footer {
            background-color: #f5f5f5;
            padding: 15px;
            text-align: center;
            font-size: 12px;
            color: #666;
            border-top: 1px solid #e0e0e0;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🔔 New Demo Enquiry Received!</h1>
          </div>
          <div class="content">
            <div class="detail-box">
              <div class="detail-row">
                <span class="label">Name:</span> <strong>${name}</strong>
              </div>
              <div class="detail-row">
                <span class="label">Email:</span> <strong>${email}</strong>
              </div>
              <div class="detail-row">
                <span class="label">Phone:</span> <strong>+91 ${phone}</strong>
              </div>
              <div class="detail-row">
                <span class="label">Date:</span> <strong>${new Date().toLocaleString('en-IN')}</strong>
              </div>
            </div>
            <p style="color: #666; margin-top: 20px;">Please follow up with the customer as soon as possible to schedule the demo.</p>
          </div>
          <div class="footer">
            <p>ICA Enquiry Management System</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.USER_EMAIL,
        pass: process.env.EMAIL_PASS,
      },
    });

    // Send confirmation to user
    await transporter.sendMail({
      from: `"Impetus Consulting Associates" <${process.env.USER_EMAIL}>`,
      to: email,
    cc: process.env.CC_RECEIVER_EMAIL,
      subject: 'Demo Enquiry Received - Impetus Consulting Associates',
      html: userEmailHtml,
      replyTo: process.env.RECEIVER_EMAIL || process.env.USER_EMAIL
    });

    // Send notification to admin
    await transporter.sendMail({
      from: `"ICA Enquiry System" <${process.env.USER_EMAIL}>`,
      to: process.env.RECEIVER_EMAIL || process.env.USER_EMAIL,
      cc: process.env.CC_RECEIVER_EMAIL,
      subject: `🔔 New Demo Enquiry: ${name}`,
      html: adminEmailHtml
    });

    // Success response
    res.status(201).json({
      message: "Demo enquiry submitted successfully! Our team will contact you shortly.",
      enquiryId: savedEnquiry._id,
      success: true
    });

  } catch (error) {
    console.error('Error while saving enquiry:', error);
    res.status(500).json({ error: "Failed to save enquiry. Please try again later." });
  }
});

const __dirname = path.resolve();

app.use(express.static(path.join(__dirname, 'frontend', 'dist')));

app.get('/*allroutes', (req, res) => {
  res.sendFile(path.resolve(__dirname, "frontend", "dist", "index.html"));
});

app.listen(process.env.PORT, () => console.log(`Server successfully runs on port ${process.env.PORT}`))
