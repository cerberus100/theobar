import nodemailer from 'nodemailer';

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
}[character]));

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: 'Method not allowed' });
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({ message: 'Invalid form data' });
    }

    const { name, email, phone, message } = req.body;

    if ([name, email, message].some((value) => typeof value !== 'string' || !value.trim())) {
        return res.status(400).json({ message: 'Missing required fields' });
    }

    if (phone !== undefined && typeof phone !== 'string') {
        return res.status(400).json({ message: 'Invalid form data' });
    }

    const hasZohoConfig = ['ZOHO_SMTP_HOST', 'ZOHO_SMTP_USER', 'ZOHO_SMTP_PASSWORD']
        .some((key) => process.env[key] !== undefined);
    let smtpHost = hasZohoConfig ? process.env.ZOHO_SMTP_HOST : process.env.EMAIL_HOST || 'smtppro.zoho.com';
    const smtpUser = hasZohoConfig ? process.env.ZOHO_SMTP_USER : process.env.EMAIL_USER;
    const smtpPassword = hasZohoConfig ? process.env.ZOHO_SMTP_PASSWORD : process.env.EMAIL_PASS;

    if (!smtpHost || !smtpUser || !smtpPassword) {
        console.error('Email configuration missing: SMTP host, username or password');
        return res.status(500).json({ message: 'Failed to send email' });
    }

    // This confirmed US Zoho Mail Free mailbox was migrated with the paid endpoint.
    // Correct that migration setting without changing other accounts or regions.
    if (hasZohoConfig && smtpUser === 'admin@o-nola.com' && smtpHost === 'smtppro.zoho.com') {
        smtpHost = 'smtp.zoho.com';
    }

    try {
        // Create a transporter using environment variables
        // These must be set in the Vercel Dashboard
        const port = Number(process.env.EMAIL_PORT || '587');
        const transporter = nodemailer.createTransport({
            host: smtpHost,
            port,
            secure: port === 465,
            requireTLS: port !== 465, // Port 587 must upgrade to STARTTLS.
            auth: {
                user: smtpUser,
                pass: smtpPassword,
            },
        });

        // Email content
        const mailOptions = {
            from: { name: 'The O Bar', address: smtpUser },
            replyTo: email, // Reply to the user
            to: process.env.EMAIL_TO || smtpUser, // Send TO yourself
            subject: `Website Inquiry: ${name}`,
            text: `
Name: ${name}
Email: ${email}
Phone: ${phone || 'Not provided'}

Message:
${message}
            `,
            html: `
<h3>New Website Inquiry</h3>
<p><strong>Name:</strong> ${escapeHtml(name)}</p>
<p><strong>Email:</strong> ${escapeHtml(email)}</p>
<p><strong>Phone:</strong> ${escapeHtml(phone || 'Not provided')}</p>
<br/>
<p><strong>Message:</strong></p>
<p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
            `,
        };

        // Send email
        await transporter.sendMail(mailOptions);

        return res.status(200).json({ message: 'Email sent successfully' });
    } catch (error) {
        console.error('Email send error:', error);
        return res.status(500).json({ message: 'Failed to send email' });
    }
}
